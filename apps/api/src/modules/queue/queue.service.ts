import { Prisma, ResourceStatus, StepStatus, UrgencyLevel, VisitStatus } from '@prisma/client';
import { prisma } from '../../shared/db/prisma';
import { AppError } from '../../shared/middleware/errorHandler';
import { broadcaster } from '../../shared/realtime/broadcaster';
import {
  calculatePriorityScore,
  estimateQueueWaitTimes,
  findUnlockableStepIds,
  selectNextStepForResource,
  type EngineResource,
  type EngineStep,
} from './queue.engine';

function toEngineSteps(
  steps: Prisma.VisitStepGetPayload<{
    include: {
      visit: { include: { steps: { select: { id: true; status: true } } } };
      testType: true;
    };
  }>[],
): EngineStep[] {
  return steps.map((s) => ({
    id: s.id,
    visitId: s.visitId,
    testCode: s.testType.code,
    avgDurationMin: s.testType.avgDurationMin,
    status: s.status,
    dependsOnStepIds: s.dependsOnStepIds,
    readyAt: s.readyAt,
    startedAt: s.startedAt,
    assignedResourceId: s.assignedResourceId,
    visitType: s.visit.visitType,
    urgency: s.visit.urgency,
    scheduledAt: s.visit.scheduledAt,
    manualPriorityBoost: s.visit.manualPriorityBoost,
    remainingBlockedSteps: s.visit.steps.filter((st) => st.status === StepStatus.BLOCKED).length,
  }));
}

function toEngineResources(
  resources: Prisma.ResourceGetPayload<{
    include: {
      assignedSteps: {
        where: { status: 'IN_PROGRESS' };
        include: { testType: true };
        take: 1;
      };
    };
  }>[],
): EngineResource[] {
  return resources.map((r) => {
    const active = r.assignedSteps[0];
    return {
      id: r.id,
      code: r.code,
      supportedTestCodes: r.supportedTestCodes,
      status: r.status,
      unavailableUntil: r.unavailableUntil,
      activeStepStartedAt: active?.startedAt ?? null,
      activeStepDurationMin: active?.testType.avgDurationMin ?? null,
    };
  });
}

let lastRecalcAt = 0;
const RECALC_TTL_MS = 30_000;

export async function recalculateQueue() {
  const now = new Date();
  const [readyRows, resourceRows] = await Promise.all([
    prisma.visitStep.findMany({
      where: {
        status: StepStatus.READY,
        visit: { status: { in: [VisitStatus.WAITING, VisitStatus.IN_PROGRESS] } },
      },
      include: {
        testType: true,
        visit: { include: { steps: { select: { id: true, status: true } } } },
      },
    }),
    prisma.resource.findMany({
      include: {
        assignedSteps: {
          where: { status: StepStatus.IN_PROGRESS },
          include: { testType: true },
          take: 1,
        },
      },
    }),
  ]);

  const engineSteps = toEngineSteps(readyRows);
  const engineResources = toEngineResources(resourceRows);
  const estimates = estimateQueueWaitTimes(engineSteps, engineResources, now);

  const changedRows = readyRows
    .map((row) => {
      const est = estimates.get(row.id);
      if (!est) return null;
      if (row.priorityScore === est.breakdown.score && row.estimatedWaitMin === est.estimatedWaitMin) {
        return null;
      }
      return { id: row.id, score: est.breakdown.score, wait: est.estimatedWaitMin };
    })
    .filter((r): r is { id: string; score: number; wait: number } => r !== null);

  if (changedRows.length > 0) {
    const values = Prisma.join(
      changedRows.map((r) => Prisma.sql`(${r.id}, ${r.score}::double precision, ${r.wait}::integer)`),
    );
    await prisma.$executeRaw`
      UPDATE "VisitStep" AS vs
      SET "priorityScore" = v.score,
          "estimatedWaitMin" = v.wait,
          "updatedAt" = NOW()
      FROM (VALUES ${values}) AS v(id, score, wait)
      WHERE vs.id = v.id
    `;
  }

  lastRecalcAt = Date.now();
}

export async function getLiveQueueState() {
  if (Date.now() - lastRecalcAt > RECALC_TTL_MS) {
    await recalculateQueue();
  }
  const now = new Date();

  const [steps, resources, events, testTypes] = await Promise.all([
    prisma.visitStep.findMany({
      where: {
        visit: { status: { in: [VisitStatus.WAITING, VisitStatus.IN_PROGRESS] } },
      },
      include: {
        testType: true,
        assignedResource: true,
        visit: {
          include: {
            steps: {
              include: { testType: true },
              orderBy: { stepOrder: 'asc' },
            },
          },
        },
      },
      orderBy: [{ priorityScore: 'desc' }, { readyAt: 'asc' }],
    }),
    prisma.resource.findMany({
      orderBy: [{ kind: 'asc' }, { code: 'asc' }],
      include: {
        assignedSteps: {
          where: { status: StepStatus.IN_PROGRESS },
          include: { visit: true, testType: true },
          take: 1,
        },
      },
    }),
    prisma.queueEvent.findMany({
      orderBy: { createdAt: 'desc' },
      take: 25,
    }),
    prisma.testType.findMany({ orderBy: { code: 'asc' } }),
  ]);

  const readyQueue = steps
    .filter((s) => s.status === StepStatus.READY)
    .map((s) => {
      const blockedCount = s.visit.steps.filter((st) => st.status === StepStatus.BLOCKED).length;
      const breakdown = calculatePriorityScore({
        visitType: s.visit.visitType,
        urgency: s.visit.urgency,
        scheduledAt: s.visit.scheduledAt,
        readyAt: s.readyAt ?? s.visit.arrivedAt,
        remainingBlockedSteps: blockedCount,
        manualPriorityBoost: s.visit.manualPriorityBoost,
        now,
      });
      return {
        ...s,
        scoreBreakdown: breakdown,
      };
    });

  const inProgress = steps.filter((s) => s.status === StepStatus.IN_PROGRESS);
  const blocked = steps.filter((s) => s.status === StepStatus.BLOCKED);

  return {
    readyQueue,
    inProgress,
    blocked,
    resources,
    events,
    testTypes,
    serverTime: now.toISOString(),
  };
}

export async function assignNextForResource(resourceId: string) {
  const now = new Date();
  const resource = await prisma.resource.findUnique({ where: { id: resourceId } });
  if (!resource) throw new AppError(404, 'Resource not found');
  if (resource.status !== ResourceStatus.AVAILABLE) {
    throw new AppError(409, `Resource ${resource.name} is currently ${resource.status}`);
  }

  const readyRows = await prisma.visitStep.findMany({
    where: {
      status: StepStatus.READY,
      visit: { status: { in: [VisitStatus.WAITING, VisitStatus.IN_PROGRESS] } },
    },
    include: {
      testType: true,
      visit: { include: { steps: { select: { id: true, status: true } } } },
    },
  });

  const selected = selectNextStepForResource(
    { supportedTestCodes: resource.supportedTestCodes, status: resource.status },
    toEngineSteps(readyRows),
    now,
  );

  if (!selected) {
    throw new AppError(404, `No compatible waiting patients for ${resource.name}`);
  }

  const updated = await prisma.$transaction(async (tx) => {
    // Optimistic concurrency guard: claim resource only if still AVAILABLE
    const claimedResource = await tx.resource.updateMany({
      where: { id: resource.id, status: ResourceStatus.AVAILABLE },
      data: { status: ResourceStatus.BUSY },
    });
    if (claimedResource.count === 0) {
      throw new AppError(409, `Resource ${resource.name} was just claimed by another request`);
    }

    // Optimistic guard: claim step only if still READY
    const claimedStep = await tx.visitStep.updateMany({
      where: { id: selected.step.id, status: StepStatus.READY },
      data: {
        status: StepStatus.IN_PROGRESS,
        assignedResourceId: resource.id,
        startedAt: now,
        estimatedWaitMin: 0,
      },
    });
    if (claimedStep.count === 0) {
      throw new AppError(409, 'Selected patient step was just assigned elsewhere; please retry');
    }

    const step = await tx.visitStep.findUniqueOrThrow({
      where: { id: selected.step.id },
      include: { visit: true, testType: true, assignedResource: true },
    });

    await tx.visit.update({
      where: { id: step.visitId },
      data: { status: VisitStatus.IN_PROGRESS },
    });

    await tx.queueEvent.create({
      data: {
        visitId: step.visitId,
        eventType: 'STEP_STARTED',
        message: `Token ${step.visit.tokenNumber} (${step.visit.patientName}) called to ${resource.name} for ${step.testType.name}.`,
      },
    });

    return step;
  });

  await recalculateQueue();
  broadcaster.broadcast({
    type: 'QUEUE_UPDATED',
    message: `${updated.visit.tokenNumber} started at ${resource.name}`,
  });

  return updated;
}

export async function completeStep(stepId: string) {
  const now = new Date();
  const step = await prisma.visitStep.findUnique({
    where: { id: stepId },
    include: { visit: true, testType: true, assignedResource: true },
  });

  if (!step) throw new AppError(404, 'Visit step not found');
  if (step.status !== StepStatus.IN_PROGRESS) {
    throw new AppError(409, 'Only IN_PROGRESS steps can be completed');
  }

  const result = await prisma.$transaction(async (tx) => {
    await tx.visitStep.update({
      where: { id: stepId },
      data: { status: StepStatus.COMPLETED, completedAt: now },
    });

    if (step.assignedResourceId) {
      await tx.resource.update({
        where: { id: step.assignedResourceId },
        data: { status: ResourceStatus.AVAILABLE, unavailableUntil: null, statusReason: null },
      });
    }

    const visitSteps = await tx.visitStep.findMany({
      where: { visitId: step.visitId },
      orderBy: { stepOrder: 'asc' },
    });

    const unlockIds = findUnlockableStepIds(visitSteps);
    if (unlockIds.length > 0) {
      await tx.visitStep.updateMany({
        where: { id: { in: unlockIds } },
        data: { status: StepStatus.READY, readyAt: now },
      });
    }

    const allDone = visitSteps.every(
      (s) => s.id === stepId || s.status === StepStatus.COMPLETED || s.status === StepStatus.SKIPPED,
    );

    if (allDone) {
      await tx.visit.update({
        where: { id: step.visitId },
        data: { status: VisitStatus.COMPLETED, completedAt: now },
      });
    }

    await tx.queueEvent.create({
      data: {
        visitId: step.visitId,
        eventType: 'STEP_COMPLETED',
        message: allDone
          ? `Token ${step.visit.tokenNumber} completed ${step.testType.name} and finished their visit.`
          : `Token ${step.visit.tokenNumber} completed ${step.testType.name}${unlockIds.length > 0 ? ' — next step unlocked!' : '.'}`,
      },
    });

    return { unlockedCount: unlockIds.length, visitCompleted: allDone };
  });

  await recalculateQueue();
  broadcaster.broadcast({
    type: 'STEP_COMPLETED',
    message: `Completed ${step.testType.name} for ${step.visit.tokenNumber}`,
  });

  return result;
}

export async function overrideVisitPriority(
  visitId: string,
  input: { manualPriorityBoost?: number; urgency?: UrgencyLevel; reason?: string },
) {
  const visit = await prisma.visit.findUnique({ where: { id: visitId } });
  if (!visit) throw new AppError(404, 'Visit not found');

  const updated = await prisma.visit.update({
    where: { id: visitId },
    data: {
      ...(input.manualPriorityBoost !== undefined ? { manualPriorityBoost: input.manualPriorityBoost } : {}),
      ...(input.urgency !== undefined ? { urgency: input.urgency } : {}),
    },
  });

  await prisma.queueEvent.create({
    data: {
      visitId: visit.id,
      eventType: 'MANUAL_OVERRIDE',
      message: `Staff updated priority for ${visit.tokenNumber} (${visit.patientName})${input.reason ? `: ${input.reason}` : '.'}`,
    },
  });

  await recalculateQueue();
  broadcaster.broadcast({
    type: 'QUEUE_UPDATED',
    message: `Priority updated for ${visit.tokenNumber}`,
  });

  return updated;
}

export async function listQueueEvents(page: number = 1, limit: number = 15) {
  const safePage = Math.max(1, page);
  const safeLimit = Math.min(50, Math.max(1, limit));

  const [items, total] = await Promise.all([
    prisma.queueEvent.findMany({
      orderBy: { createdAt: 'desc' },
      skip: (safePage - 1) * safeLimit,
      take: safeLimit,
    }),
    prisma.queueEvent.count(),
  ]);

  return {
    items,
    pagination: {
      page: safePage,
      limit: safeLimit,
      total,
      totalPages: Math.max(1, Math.ceil(total / safeLimit)),
    },
  };
}

