export type EngineVisitType = 'APPOINTMENT' | 'WALK_IN';
export type EngineUrgency = 'ROUTINE' | 'URGENT';
export type EngineStepStatus = 'BLOCKED' | 'READY' | 'IN_PROGRESS' | 'COMPLETED' | 'SKIPPED';
export type EngineResourceStatus = 'AVAILABLE' | 'BUSY' | 'DELAYED' | 'DOWN';

export interface ScoreInput {
  visitType: EngineVisitType;
  urgency: EngineUrgency;
  scheduledAt: Date | null;
  readyAt: Date;
  remainingBlockedSteps: number;
  manualPriorityBoost: number;
  now?: Date;
}

export interface ScoreBreakdown {
  score: number;
  urgencyWeight: number;
  appointmentWeight: number;
  agingWeight: number;
  multiStepBonus: number;
  manualBoost: number;
  waitMinutes: number;
  adherenceLabel: 'URGENT' | 'ON_TIME_APPT' | 'EARLY_APPT' | 'LATE_APPT' | 'WALK_IN';
}

export interface EngineStep {
  id: string;
  visitId: string;
  testCode: string;
  avgDurationMin: number;
  status: EngineStepStatus;
  dependsOnStepIds: string[];
  readyAt: Date | null;
  startedAt: Date | null;
  assignedResourceId: string | null;
  visitType: EngineVisitType;
  urgency: EngineUrgency;
  scheduledAt: Date | null;
  manualPriorityBoost: number;
  remainingBlockedSteps: number;
}

export interface EngineResource {
  id: string;
  code: string;
  supportedTestCodes: string[];
  status: EngineResourceStatus;
  unavailableUntil: Date | null;
  activeStepStartedAt: Date | null;
  activeStepDurationMin: number | null;
}

const URGENCY_WEIGHT = 120;
const ON_TIME_APPT_WEIGHT = 40;
const EARLY_APPT_PENALTY = -30;
const AGING_RATE_PER_MIN = 1.5;
const MULTI_STEP_BONUS = 8;

/**
 * Computes a transparent, deterministic priority score for a READY visit step.
 * Higher score = served sooner.
 */
export function calculatePriorityScore(input: ScoreInput): ScoreBreakdown {
  const now = input.now ?? new Date();
  const waitMinutes = Math.max(0, Math.round((now.getTime() - input.readyAt.getTime()) / 60_000));

  const urgencyWeight = input.urgency === 'URGENT' ? URGENCY_WEIGHT : 0;

  let appointmentWeight = 0;
  let adherenceLabel: ScoreBreakdown['adherenceLabel'] = 'WALK_IN';

  if (input.urgency === 'URGENT') {
    adherenceLabel = 'URGENT';
  }

  if (input.visitType === 'APPOINTMENT' && input.scheduledAt) {
    const minutesToSlot = (input.scheduledAt.getTime() - now.getTime()) / 60_000;
    if (minutesToSlot > 30) {
      // Arrived more than 30 min early: hold until slot window unless capacity is idle
      appointmentWeight = EARLY_APPT_PENALTY;
      if (adherenceLabel !== 'URGENT') adherenceLabel = 'EARLY_APPT';
    } else if (minutesToSlot >= -20) {
      // Within [-20m late, +30m early] window
      appointmentWeight = ON_TIME_APPT_WEIGHT;
      if (adherenceLabel !== 'URGENT') adherenceLabel = 'ON_TIME_APPT';
    } else {
      // More than 20 min late: forfeits appointment priority boost
      appointmentWeight = 0;
      if (adherenceLabel !== 'URGENT') adherenceLabel = 'LATE_APPT';
    }
  }

  const agingWeight = Number((waitMinutes * AGING_RATE_PER_MIN).toFixed(1));
  const multiStepBonus = Math.max(0, input.remainingBlockedSteps) * MULTI_STEP_BONUS;
  const manualBoost = input.manualPriorityBoost || 0;

  const score = Number(
    (urgencyWeight + appointmentWeight + agingWeight + multiStepBonus + manualBoost).toFixed(1),
  );

  return {
    score,
    urgencyWeight,
    appointmentWeight,
    agingWeight,
    multiStepBonus,
    manualBoost,
    waitMinutes,
    adherenceLabel,
  };
}

/**
 * Returns IDs of BLOCKED steps whose prerequisite steps are all COMPLETED.
 */
export function findUnlockableStepIds(
  steps: Array<{ id: string; status: EngineStepStatus; dependsOnStepIds: string[] }>,
): string[] {
  const completedIds = new Set(
    steps.filter((s) => s.status === 'COMPLETED').map((s) => s.id),
  );

  return steps
    .filter(
      (s) =>
        s.status === 'BLOCKED' &&
        s.dependsOnStepIds.every((depId) => completedIds.has(depId)),
    )
    .map((s) => s.id);
}

/**
 * Selects the highest-priority READY step compatible with a given resource.
 */
export function selectNextStepForResource(
  resource: Pick<EngineResource, 'supportedTestCodes' | 'status'>,
  readySteps: EngineStep[],
  now: Date = new Date(),
): { step: EngineStep; breakdown: ScoreBreakdown } | null {
  if (resource.status !== 'AVAILABLE') return null;

  const compatible = readySteps.filter(
    (s) => s.status === 'READY' && resource.supportedTestCodes.includes(s.testCode),
  );
  if (compatible.length === 0) return null;

  const scored = compatible.map((step) => ({
    step,
    breakdown: calculatePriorityScore({
      visitType: step.visitType,
      urgency: step.urgency,
      scheduledAt: step.scheduledAt,
      readyAt: step.readyAt ?? now,
      remainingBlockedSteps: step.remainingBlockedSteps,
      manualPriorityBoost: step.manualPriorityBoost,
      now,
    }),
  }));

  scored.sort((a, b) => b.breakdown.score - a.breakdown.score);
  return scored[0];
}

/**
 * Estimates wait time (in minutes) for every READY step across all test types,
 * accounting for busy resources, delayed doctors, and down equipment.
 */
export function estimateQueueWaitTimes(
  readySteps: EngineStep[],
  resources: EngineResource[],
  now: Date = new Date(),
): Map<string, { estimatedWaitMin: number; breakdown: ScoreBreakdown }> {
  const results = new Map<string, { estimatedWaitMin: number; breakdown: ScoreBreakdown }>();

  // Group ready steps by testCode
  const byTestCode = new Map<string, Array<{ step: EngineStep; breakdown: ScoreBreakdown }>>();
  for (const step of readySteps) {
    if (step.status !== 'READY') continue;
    const breakdown = calculatePriorityScore({
      visitType: step.visitType,
      urgency: step.urgency,
      scheduledAt: step.scheduledAt,
      readyAt: step.readyAt ?? now,
      remainingBlockedSteps: step.remainingBlockedSteps,
      manualPriorityBoost: step.manualPriorityBoost,
      now,
    });
    const list = byTestCode.get(step.testCode) ?? [];
    list.push({ step, breakdown });
    byTestCode.set(step.testCode, list);
  }

  for (const [testCode, items] of byTestCode.entries()) {
    items.sort((a, b) => b.breakdown.score - a.breakdown.score);

    // Find all resources that can handle this testCode and compute when each becomes free
    const compatibleResources = resources.filter((r) => r.supportedTestCodes.includes(testCode));

    if (compatibleResources.length === 0) {
      for (const item of items) {
        results.set(item.step.id, { estimatedWaitMin: 999, breakdown: item.breakdown });
      }
      continue;
    }

    const freeAtOffsets = compatibleResources.map((r) => {
      if (r.status === 'AVAILABLE') return 0;
      if (r.status === 'BUSY' && r.activeStepStartedAt && r.activeStepDurationMin) {
        const elapsed = (now.getTime() - r.activeStepStartedAt.getTime()) / 60_000;
        // If running long, assume at least 3 more minutes
        return Math.max(3, Math.ceil(r.activeStepDurationMin - elapsed));
      }
      if ((r.status === 'DELAYED' || r.status === 'DOWN') && r.unavailableUntil) {
        return Math.max(5, Math.ceil((r.unavailableUntil.getTime() - now.getTime()) / 60_000));
      }
      return 30;
    });

    for (const item of items) {
      // Pick the resource slot that becomes free earliest
      freeAtOffsets.sort((a, b) => a - b);
      const waitMin = freeAtOffsets[0];
      results.set(item.step.id, {
        estimatedWaitMin: waitMin,
        breakdown: item.breakdown,
      });
      // Advance that resource's next-free time by this step's duration
      freeAtOffsets[0] = waitMin + item.step.avgDurationMin;
    }
  }

  return results;
}

