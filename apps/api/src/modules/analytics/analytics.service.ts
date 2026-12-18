import { ResourceStatus, StepStatus, VisitStatus } from '@prisma/client';
import { prisma } from '../../shared/db/prisma';

export async function getAnalyticsSummary() {
  const now = new Date();

  const [visits, readySteps, resources, testTypes] = await Promise.all([
    prisma.visit.findMany({ select: { id: true, status: true, visitType: true, urgency: true, arrivedAt: true, completedAt: true } }),
    prisma.visitStep.findMany({
      where: { status: StepStatus.READY },
      include: { testType: true },
    }),
    prisma.resource.findMany(),
    prisma.testType.findMany({ orderBy: { code: 'asc' } }),
  ]);

  const waitingVisits = visits.filter((v) => v.status === VisitStatus.WAITING).length;
  const inProgressVisits = visits.filter((v) => v.status === VisitStatus.IN_PROGRESS).length;
  const completedVisits = visits.filter((v) => v.status === VisitStatus.COMPLETED).length;

  const currentWaitMinutes = readySteps.map((s) =>
    Math.max(0, Math.round((now.getTime() - (s.readyAt ?? now).getTime()) / 60_000)),
  );
  const avgWaitMin =
    currentWaitMinutes.length > 0
      ? Math.round(currentWaitMinutes.reduce((a, b) => a + b, 0) / currentWaitMinutes.length)
      : 0;
  const maxWaitMin = currentWaitMinutes.length > 0 ? Math.max(...currentWaitMinutes) : 0;

  // Per-test-type bottleneck breakdown
  const byTestType = testTypes.map((tt) => {
    const queueSteps = readySteps.filter((s) => s.testTypeId === tt.id);
    const compatibleResources = resources.filter((r) => r.supportedTestCodes.includes(tt.code));
    const availableCount = compatibleResources.filter((r) => r.status === ResourceStatus.AVAILABLE).length;
    const busyCount = compatibleResources.filter((r) => r.status === ResourceStatus.BUSY).length;
    const downOrDelayedCount = compatibleResources.filter(
      (r) => r.status === ResourceStatus.DOWN || r.status === ResourceStatus.DELAYED,
    ).length;

    const avgEtaMin =
      queueSteps.length > 0
        ? Math.round(queueSteps.reduce((acc, s) => acc + s.estimatedWaitMin, 0) / queueSteps.length)
        : 0;

    const isBottleneck =
      (queueSteps.length >= 3 && availableCount === 0) ||
      (queueSteps.length > 0 && downOrDelayedCount > 0) ||
      avgEtaMin >= 40;

    return {
      code: tt.code,
      name: tt.name,
      queueDepth: queueSteps.length,
      avgEtaMin,
      totalResources: compatibleResources.length,
      availableCount,
      busyCount,
      downOrDelayedCount,
      isBottleneck,
    };
  });

  const resourceCounts = {
    total: resources.length,
    available: resources.filter((r) => r.status === ResourceStatus.AVAILABLE).length,
    busy: resources.filter((r) => r.status === ResourceStatus.BUSY).length,
    delayed: resources.filter((r) => r.status === ResourceStatus.DELAYED).length,
    down: resources.filter((r) => r.status === ResourceStatus.DOWN).length,
  };

  return {
    kpis: {
      waitingVisits,
      inProgressVisits,
      completedVisits,
      avgWaitMin,
      maxWaitMin,
    },
    resourceCounts,
    byTestType,
    bottlenecks: byTestType.filter((t) => t.isBottleneck),
  };
}

