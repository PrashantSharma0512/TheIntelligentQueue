import { Prisma, StepStatus, UrgencyLevel, VisitStatus, VisitType } from '@prisma/client';
import { prisma } from '../../shared/db/prisma';
import { AppError } from '../../shared/middleware/errorHandler';
import { broadcaster } from '../../shared/realtime/broadcaster';
import { recalculateQueue } from '../queue/queue.service';

export async function generateNextToken(
  client: Prisma.TransactionClient | typeof prisma,
  visitType: VisitType,
  urgency: UrgencyLevel,
): Promise<string> {
  const prefix = urgency === UrgencyLevel.URGENT ? 'U' : visitType === VisitType.APPOINTMENT ? 'A' : 'W';
  const existing = await client.visit.findMany({
    where: { tokenNumber: { startsWith: `${prefix}-` } },
    select: { tokenNumber: true },
  });

  let maxNum = 99;
  for (const row of existing) {
    const parsed = Number.parseInt(row.tokenNumber.slice(prefix.length + 1), 10);
    if (!Number.isNaN(parsed) && parsed > maxNum) {
      maxNum = parsed;
    }
  }

  return `${prefix}-${String(maxNum + 1).padStart(3, '0')}`;
}

export async function createVisit(input: {
  patientName: string;
  patientAge: number;
  visitType: VisitType;
  urgency: UrgencyLevel;
  scheduledAt?: string | null;
  testCodes: string[];
  finalStepDependsOnPrevious: boolean;
  notes?: string;
}) {
  const now = new Date();
  const testTypes = await prisma.testType.findMany({
    where: { code: { in: input.testCodes } },
  });

  if (testTypes.length === 0) {
    throw new AppError(400, 'No valid test types provided');
  }

  const byCode = new Map(testTypes.map((t) => [t.code, t]));
  const orderedTests = input.testCodes.map((code) => {
    const found = byCode.get(code);
    if (!found) throw new AppError(400, `Unknown test code: ${code}`);
    return found;
  });

  const visit = await prisma.$transaction(async (tx) => {
    const tokenNumber = await generateNextToken(tx, input.visitType, input.urgency);
    const createdVisit = await tx.visit.create({
      data: {
        tokenNumber,
        patientName: input.patientName,
        patientAge: input.patientAge,
        visitType: input.visitType,
        urgency: input.urgency,
        status: VisitStatus.WAITING,
        scheduledAt: input.scheduledAt ? new Date(input.scheduledAt) : null,
        arrivedAt: now,
        notes: input.notes,
      },
    });

    const createdStepIds: string[] = [];
    for (let i = 0; i < orderedTests.length; i++) {
      const isLast = i === orderedTests.length - 1;
      const shouldBlock = input.finalStepDependsOnPrevious && orderedTests.length > 1 && isLast;

      const step = await tx.visitStep.create({
        data: {
          visitId: createdVisit.id,
          testTypeId: orderedTests[i].id,
          stepOrder: i + 1,
          dependsOnStepIds: shouldBlock ? [...createdStepIds] : [],
          status: shouldBlock ? StepStatus.BLOCKED : StepStatus.READY,
          readyAt: shouldBlock ? null : now,
        },
      });
      createdStepIds.push(step.id);
    }

    await tx.queueEvent.create({
      data: {
        visitId: createdVisit.id,
        eventType: 'CHECK_IN',
        message: `${tokenNumber} (${input.patientName}) checked in for ${orderedTests.map((t) => t.code).join(' → ')}.`,
      },
    });

    return createdVisit;
  });

  await recalculateQueue();
  broadcaster.broadcast({
    type: 'QUEUE_UPDATED',
    message: `New check-in: ${visit.tokenNumber} (${input.patientName})`,
  });

  return prisma.visit.findUnique({
    where: { id: visit.id },
    include: { steps: { include: { testType: true }, orderBy: { stepOrder: 'asc' } } },
  });
}

export async function listVisits(options?: {
  status?: VisitStatus;
  search?: string;
  page?: number;
  limit?: number;
}) {
  const page = Math.max(1, options?.page ?? 1);
  const limit = Math.min(100, Math.max(1, options?.limit ?? 20));
  const search = options?.search?.trim();

  const where: Prisma.VisitWhereInput = {
    ...(options?.status ? { status: options.status } : {}),
    ...(search
      ? {
          OR: [
            { tokenNumber: { contains: search, mode: 'insensitive' } },
            { patientName: { contains: search, mode: 'insensitive' } },
          ],
        }
      : {}),
  };

  const [items, total] = await Promise.all([
    prisma.visit.findMany({
      where,
      include: {
        steps: {
          include: { testType: true, assignedResource: true },
          orderBy: { stepOrder: 'asc' },
        },
      },
      orderBy: { arrivedAt: 'desc' },
      skip: (page - 1) * limit,
      take: limit,
    }),
    prisma.visit.count({ where }),
  ]);

  return {
    items,
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    },
  };
}

export async function updateVisitStatus(visitId: string, action: 'MARK_NO_SHOW' | 'MARK_RETURNED' | 'CANCEL') {
  const visit = await prisma.visit.findUnique({
    where: { id: visitId },
    include: { steps: true },
  });
  if (!visit) throw new AppError(404, 'Visit not found');

  if (action === 'MARK_NO_SHOW') {
    await prisma.$transaction([
      prisma.visit.update({
        where: { id: visitId },
        data: { status: VisitStatus.NO_SHOW },
      }),
      prisma.visitStep.updateMany({
        where: { visitId, status: StepStatus.READY },
        data: { status: StepStatus.SKIPPED },
      }),
      prisma.queueEvent.create({
        data: {
          visitId,
          eventType: 'NO_SHOW',
          message: `Token ${visit.tokenNumber} (${visit.patientName}) did not respond when called — placed on hold.`,
        },
      }),
    ]);
  } else if (action === 'MARK_RETURNED') {
    // Restore SKIPPED steps back to READY preserving original arrivedAt/readyAt fairness credit
    await prisma.$transaction([
      prisma.visit.update({
        where: { id: visitId },
        data: { status: VisitStatus.WAITING },
      }),
      prisma.visitStep.updateMany({
        where: { visitId, status: StepStatus.SKIPPED },
        data: { status: StepStatus.READY, readyAt: visit.arrivedAt },
      }),
      prisma.queueEvent.create({
        data: {
          visitId,
          eventType: 'PATIENT_RETURNED',
          message: `Token ${visit.tokenNumber} (${visit.patientName}) returned and rejoined the queue with wait credit preserved.`,
        },
      }),
    ]);
  } else if (action === 'CANCEL') {
    await prisma.$transaction([
      prisma.visit.update({
        where: { id: visitId },
        data: { status: VisitStatus.CANCELLED },
      }),
      prisma.visitStep.updateMany({
        where: { visitId, status: { in: [StepStatus.READY, StepStatus.BLOCKED] } },
        data: { status: StepStatus.SKIPPED },
      }),
      prisma.queueEvent.create({
        data: {
          visitId,
          eventType: 'CANCELLED',
          message: `Token ${visit.tokenNumber} (${visit.patientName}) cancelled visit.`,
        },
      }),
    ]);
  }

  await recalculateQueue();
  broadcaster.broadcast({
    type: 'QUEUE_UPDATED',
    message: `Visit ${visit.tokenNumber} updated (${action})`,
  });

  return prisma.visit.findUnique({
    where: { id: visitId },
    include: { steps: { include: { testType: true } } },
  });
}

