import { ResourceKind, ResourceStatus, StepStatus, UrgencyLevel, VisitStatus, VisitType } from '@prisma/client';
import { seedDatabase } from '../../shared/db/seed';
import { prisma } from '../../shared/db/prisma';
import { AppError } from '../../shared/middleware/errorHandler';
import { broadcaster } from '../../shared/realtime/broadcaster';
import { recalculateQueue } from '../queue/queue.service';
import { createVisit } from '../visits/visits.service';

export type SimulationScenario =
  | 'URGENT_ARRIVAL'
  | 'MORNING_RUSH'
  | 'DOCTOR_DELAY'
  | 'EQUIPMENT_DOWN'
  | 'LATE_ARRIVAL'
  | 'RESET_DEMO';

export async function runDisruptionScenario(scenario: SimulationScenario) {
  const now = new Date();

  if (scenario === 'RESET_DEMO') {
    await seedDatabase(prisma);
    await recalculateQueue();
    broadcaster.broadcast({
      type: 'DISRUPTION_TRIGGERED',
      message: 'Demo reset to initial database seed snapshot.',
    });
    return { scenario, message: 'Database reset to initial seed state.' };
  }

  if (scenario === 'URGENT_ARRIVAL') {
    const [stationTest, doctorTest, existingCount] = await Promise.all([
      prisma.testType.findFirst({ where: { resourceKind: ResourceKind.STATION }, orderBy: { code: 'asc' } }),
      prisma.testType.findFirst({ where: { resourceKind: ResourceKind.DOCTOR }, orderBy: { code: 'asc' } }),
      prisma.visit.count(),
    ]);

    const testCodes = [stationTest?.code, doctorTest?.code].filter((c): c is string => Boolean(c));
    if (testCodes.length === 0) {
      throw new AppError(400, 'No test types found in database.');
    }

    const patientLabel = `Urgent Case #${existingCount + 1}`;
    await createVisit({
      patientName: patientLabel,
      patientAge: 60,
      visitType: VisitType.WALK_IN,
      urgency: UrgencyLevel.URGENT,
      testCodes,
      finalStepDependsOnPrevious: testCodes.length > 1,
      notes: 'Urgent arrival classified by clinical staff',
    });

    const msg = `Urgent patient ${patientLabel} arrived (${testCodes.join(' → ')}).`;
    broadcaster.broadcast({ type: 'DISRUPTION_TRIGGERED', message: msg });
    return { scenario, message: msg };
  }

  if (scenario === 'MORNING_RUSH') {
    const [testTypes, existingTokens, existingCount] = await Promise.all([
      prisma.testType.findMany({ orderBy: { code: 'asc' } }),
      prisma.visit.findMany({ select: { tokenNumber: true } }),
      prisma.visit.count(),
    ]);

    if (testTypes.length === 0) {
      throw new AppError(400, 'No test types found in database.');
    }

    const nextSuffix = (prefix: string) => {
      let max = 99;
      for (const row of existingTokens) {
        if (row.tokenNumber.startsWith(`${prefix}-`)) {
          const n = Number.parseInt(row.tokenNumber.slice(prefix.length + 1), 10);
          if (!Number.isNaN(n) && n > max) max = n;
        }
      }
      return max + 1;
    };

    let nextAppt = nextSuffix('A');
    let nextWalkIn = nextSuffix('W');
    const batchSize = 8;

    await prisma.$transaction(async (tx) => {
      for (let i = 0; i < batchSize; i++) {
        const isAppt = i % 2 === 0;
        const testType = testTypes[i % testTypes.length];
        const tokenNumber = isAppt
          ? `A-${String(nextAppt++).padStart(3, '0')}`
          : `W-${String(nextWalkIn++).padStart(3, '0')}`;

        await tx.visit.create({
          data: {
            tokenNumber,
            patientName: `Rush Patient #${existingCount + i + 1}`,
            patientAge: 25 + ((i * 7) % 45),
            visitType: isAppt ? VisitType.APPOINTMENT : VisitType.WALK_IN,
            urgency: UrgencyLevel.ROUTINE,
            status: VisitStatus.WAITING,
            scheduledAt: isAppt ? new Date(now.getTime() + 10 * 60_000) : null,
            arrivedAt: now,
            notes: 'Rush arrival batch',
            steps: {
              create: {
                testTypeId: testType.id,
                stepOrder: 1,
                status: StepStatus.READY,
                readyAt: now,
              },
            },
          },
        });
      }

      await tx.queueEvent.create({
        data: {
          eventType: 'MORNING_RUSH',
          message: `Morning rush: ${batchSize} new patients checked in across DB test types.`,
        },
      });
    });

    await recalculateQueue();
    const msg = `Morning rush: ${batchSize} new patients checked in across DB test types.`;
    broadcaster.broadcast({ type: 'DISRUPTION_TRIGGERED', message: msg });
    return { scenario, message: msg };
  }

  if (scenario === 'DOCTOR_DELAY') {
    const doctor = await prisma.resource.findFirst({
      where: { kind: ResourceKind.DOCTOR, status: ResourceStatus.AVAILABLE },
      orderBy: { code: 'asc' },
    });
    if (!doctor) {
      throw new AppError(404, 'No available doctor found in database to mark delayed.');
    }

    await prisma.resource.update({
      where: { id: doctor.id },
      data: {
        status: ResourceStatus.DELAYED,
        unavailableUntil: new Date(now.getTime() + 45 * 60_000),
        statusReason: 'Delayed (+45m)',
      },
    });
    await prisma.queueEvent.create({
      data: {
        eventType: 'DOCTOR_DELAY',
        message: `${doctor.name} delayed by 45 minutes — compatible visits route to available doctors.`,
      },
    });

    await recalculateQueue();
    const msg = `${doctor.name} marked DELAYED (45m); ETAs recalculated.`;
    broadcaster.broadcast({ type: 'DISRUPTION_TRIGGERED', message: msg });
    return { scenario, message: msg };
  }

  if (scenario === 'EQUIPMENT_DOWN') {
    const station = await prisma.resource.findFirst({
      where: { kind: ResourceKind.STATION, status: ResourceStatus.AVAILABLE },
      orderBy: { code: 'asc' },
    });
    if (!station) {
      throw new AppError(404, 'No available diagnostic station found in database.');
    }

    await prisma.resource.update({
      where: { id: station.id },
      data: {
        status: ResourceStatus.DOWN,
        unavailableUntil: new Date(now.getTime() + 60 * 60_000),
        statusReason: 'Equipment maintenance fault (est. 60m)',
      },
    });
    await prisma.queueEvent.create({
      data: {
        eventType: 'EQUIPMENT_DOWN',
        message: `${station.name} went DOWN for ~60 minutes — queue ETAs recalculated across active stations.`,
      },
    });

    await recalculateQueue();
    const msg = `${station.name} marked DOWN (60m); queue ETAs updated.`;
    broadcaster.broadcast({ type: 'DISRUPTION_TRIGGERED', message: msg });
    return { scenario, message: msg };
  }

  if (scenario === 'LATE_ARRIVAL') {
    const [doctorConsult, anyTest, existingCount] = await Promise.all([
      prisma.testType.findFirst({ where: { resourceKind: ResourceKind.DOCTOR }, orderBy: { code: 'asc' } }),
      prisma.testType.findFirst({ orderBy: { code: 'asc' } }),
      prisma.visit.count(),
    ]);

    const selectedTest = doctorConsult ?? anyTest;
    if (!selectedTest) {
      throw new AppError(400, 'No test types found in database.');
    }

    const lateVisit = await createVisit({
      patientName: `Late Arrival #${existingCount + 1}`,
      patientAge: 46,
      visitType: VisitType.APPOINTMENT,
      urgency: UrgencyLevel.ROUTINE,
      scheduledAt: new Date(now.getTime() - 45 * 60_000).toISOString(),
      testCodes: [selectedTest.code],
      finalStepDependsOnPrevious: false,
      notes: 'Arrived 45m late — appointment boost forfeited for fairness',
    });

    const msg = `Late arrival ${lateVisit?.tokenNumber ?? ''} placed in routine fairness tier.`;
    broadcaster.broadcast({ type: 'DISRUPTION_TRIGGERED', message: msg });
    return { scenario, message: msg };
  }

  return { scenario, message: 'No action taken.' };
}
