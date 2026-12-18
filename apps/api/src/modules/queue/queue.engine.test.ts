import { describe, expect, it } from 'vitest';
import {
  calculatePriorityScore,
  estimateQueueWaitTimes,
  findUnlockableStepIds,
  selectNextStepForResource,
  type EngineResource,
  type EngineStep,
} from './queue.engine';

describe('queue.engine', () => {
  const baseNow = new Date('2026-01-01T09:00:00.000Z');
  const minsAgo = (m: number) => new Date(baseNow.getTime() - m * 60_000);
  const minsLater = (m: number) => new Date(baseNow.getTime() + m * 60_000);

  describe('calculatePriorityScore & fairness rules', () => {
    it('gives staff-marked URGENT patients highest priority over recent routine appointments', () => {
      const urgentWalkIn = calculatePriorityScore({
        visitType: 'WALK_IN',
        urgency: 'URGENT',
        scheduledAt: null,
        readyAt: minsAgo(5),
        remainingBlockedSteps: 0,
        manualPriorityBoost: 0,
        now: baseNow,
      });

      const routineAppt = calculatePriorityScore({
        visitType: 'APPOINTMENT',
        urgency: 'ROUTINE',
        scheduledAt: baseNow,
        readyAt: minsAgo(15),
        remainingBlockedSteps: 0,
        manualPriorityBoost: 0,
        now: baseNow,
      });

      expect(urgentWalkIn.score).toBeGreaterThan(routineAppt.score);
      expect(urgentWalkIn.adherenceLabel).toBe('URGENT');
    });

    it('prevents walk-in starvation via anti-starvation aging', () => {
      // Walk-in waiting 60 minutes (60 * 1.5 = 90 aging points)
      const longWaitingWalkIn = calculatePriorityScore({
        visitType: 'WALK_IN',
        urgency: 'ROUTINE',
        scheduledAt: null,
        readyAt: minsAgo(60),
        remainingBlockedSteps: 0,
        manualPriorityBoost: 0,
        now: baseNow,
      });

      // Fresh on-time appointment waiting 5 minutes (40 appt + 7.5 aging = 47.5)
      const freshAppt = calculatePriorityScore({
        visitType: 'APPOINTMENT',
        urgency: 'ROUTINE',
        scheduledAt: baseNow,
        readyAt: minsAgo(5),
        remainingBlockedSteps: 0,
        manualPriorityBoost: 0,
        now: baseNow,
      });

      expect(longWaitingWalkIn.score).toBeGreaterThan(freshAppt.score);
    });

    it('penalizes very early arrivals (>30m early) and strips boost from late arrivals (>20m late)', () => {
      const early = calculatePriorityScore({
        visitType: 'APPOINTMENT',
        urgency: 'ROUTINE',
        scheduledAt: minsLater(90),
        readyAt: minsAgo(5),
        remainingBlockedSteps: 0,
        manualPriorityBoost: 0,
        now: baseNow,
      });

      const late = calculatePriorityScore({
        visitType: 'APPOINTMENT',
        urgency: 'ROUTINE',
        scheduledAt: minsAgo(45),
        readyAt: minsAgo(2),
        remainingBlockedSteps: 0,
        manualPriorityBoost: 0,
        now: baseNow,
      });

      const onTime = calculatePriorityScore({
        visitType: 'APPOINTMENT',
        urgency: 'ROUTINE',
        scheduledAt: minsLater(5),
        readyAt: minsAgo(5),
        remainingBlockedSteps: 0,
        manualPriorityBoost: 0,
        now: baseNow,
      });

      expect(early.adherenceLabel).toBe('EARLY_APPT');
      expect(late.adherenceLabel).toBe('LATE_APPT');
      expect(onTime.adherenceLabel).toBe('ON_TIME_APPT');
      expect(onTime.score).toBeGreaterThan(late.score);
      expect(late.score).toBeGreaterThan(early.score);
    });
  });

  describe('findUnlockableStepIds (multi-step dependencies)', () => {
    it('unlocks consultation only when BOTH prerequisite tests are COMPLETED', () => {
      const steps = [
        { id: 'blood', status: 'COMPLETED' as const, dependsOnStepIds: [] },
        { id: 'us', status: 'IN_PROGRESS' as const, dependsOnStepIds: [] },
        { id: 'consult', status: 'BLOCKED' as const, dependsOnStepIds: ['blood', 'us'] },
      ];

      expect(findUnlockableStepIds(steps)).toEqual([]);

      steps[1].status = 'COMPLETED' as unknown as 'IN_PROGRESS';
      expect(findUnlockableStepIds(steps)).toEqual(['consult']);
    });
  });

  describe('selectNextStepForResource & estimateQueueWaitTimes', () => {
    const resources: EngineResource[] = [
      {
        id: 'res-us-1',
        code: 'ST-US-1',
        supportedTestCodes: ['US'],
        status: 'DOWN',
        unavailableUntil: minsLater(60),
        activeStepStartedAt: null,
        activeStepDurationMin: null,
      },
      {
        id: 'res-us-2',
        code: 'ST-US-2',
        supportedTestCodes: ['US'],
        status: 'AVAILABLE',
        unavailableUntil: null,
        activeStepStartedAt: null,
        activeStepDurationMin: null,
      },
    ];

    const readySteps: EngineStep[] = [
      {
        id: 's1',
        visitId: 'v1',
        testCode: 'US',
        avgDurationMin: 20,
        status: 'READY',
        dependsOnStepIds: [],
        readyAt: minsAgo(40),
        startedAt: null,
        assignedResourceId: null,
        visitType: 'WALK_IN',
        urgency: 'ROUTINE',
        scheduledAt: null,
        manualPriorityBoost: 0,
        remainingBlockedSteps: 0,
      },
      {
        id: 's2',
        visitId: 'v2',
        testCode: 'US',
        avgDurationMin: 20,
        status: 'READY',
        dependsOnStepIds: [],
        readyAt: minsAgo(5),
        startedAt: null,
        assignedResourceId: null,
        visitType: 'APPOINTMENT',
        urgency: 'ROUTINE',
        scheduledAt: baseNow,
        manualPriorityBoost: 0,
        remainingBlockedSteps: 0,
      },
    ];

    it('picks highest-scoring compatible step for an AVAILABLE resource', () => {
      const next = selectNextStepForResource(resources[1], readySteps, baseNow);
      expect(next?.step.id).toBe('s1'); // 40m walk-in beats 5m appt (60 > 47.5)
    });

    it('accounts for DOWN equipment when estimating wait times', () => {
      const etas = estimateQueueWaitTimes(readySteps, resources, baseNow);
      expect(etas.get('s1')?.estimatedWaitMin).toBe(0); // ST-US-2 is AVAILABLE now
      expect(etas.get('s2')?.estimatedWaitMin).toBe(20); // Waits 20m on ST-US-2 (faster than 60m DOWN ST-US-1)
    });
  });
});

