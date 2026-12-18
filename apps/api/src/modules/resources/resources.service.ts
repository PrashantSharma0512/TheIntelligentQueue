import { ResourceStatus } from '@prisma/client';
import { prisma } from '../../shared/db/prisma';
import { AppError } from '../../shared/middleware/errorHandler';
import { broadcaster } from '../../shared/realtime/broadcaster';
import { recalculateQueue } from '../queue/queue.service';

export async function listResources() {
  const [resources, testTypes] = await Promise.all([
    prisma.resource.findMany({
      orderBy: [{ kind: 'asc' }, { code: 'asc' }],
      include: {
        assignedSteps: {
          where: { status: 'IN_PROGRESS' },
          include: { visit: true, testType: true },
          take: 1,
        },
      },
    }),
    prisma.testType.findMany({ orderBy: { code: 'asc' } }),
  ]);

  return { resources, testTypes };
}

export async function updateResourceStatus(
  resourceId: string,
  input: { status: ResourceStatus; durationMin?: number; reason?: string },
) {
  const resource = await prisma.resource.findUnique({ where: { id: resourceId } });
  if (!resource) throw new AppError(404, 'Resource not found');

  const now = new Date();
  const unavailableUntil =
    (input.status === ResourceStatus.DELAYED || input.status === ResourceStatus.DOWN) && input.durationMin
      ? new Date(now.getTime() + input.durationMin * 60_000)
      : null;

  const updated = await prisma.resource.update({
    where: { id: resourceId },
    data: {
      status: input.status,
      unavailableUntil,
      statusReason: input.reason ?? null,
    },
  });

  await prisma.queueEvent.create({
    data: {
      eventType: 'RESOURCE_STATUS',
      message: `${resource.name} marked ${input.status}${input.durationMin ? ` (~${input.durationMin}m)` : ''}${input.reason ? `: ${input.reason}` : '.'}`,
    },
  });

  await recalculateQueue();
  broadcaster.broadcast({
    type: 'RESOURCE_UPDATED',
    message: `${resource.name} is now ${input.status}`,
  });

  return updated;
}

