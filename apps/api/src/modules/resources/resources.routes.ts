import { ResourceStatus } from '@prisma/client';
import { Router } from 'express';
import { z } from 'zod';
import { validateBody } from '../../shared/middleware/validate';
import { listResources, updateResourceStatus } from './resources.service';

export const resourcesRouter = Router();

const updateStatusSchema = z.object({
  status: z.nativeEnum(ResourceStatus),
  durationMin: z.number().int().min(1).max(480).optional(),
  reason: z.string().max(200).optional(),
});

resourcesRouter.get('/', async (_req, res, next) => {
  try {
    const data = await listResources();
    res.json(data);
  } catch (err) {
    next(err);
  }
});

resourcesRouter.patch('/:resourceId/status', validateBody(updateStatusSchema), async (req, res, next) => {
  try {
    const updated = await updateResourceStatus(String(req.params.resourceId), req.body);
    res.json(updated);
  } catch (err) {
    next(err);
  }
});

