import { UrgencyLevel } from '@prisma/client';
import { Router } from 'express';
import { z } from 'zod';
import { validateBody } from '../../shared/middleware/validate';
import {
  assignNextForResource,
  completeStep,
  getLiveQueueState,
  listQueueEvents,
  overrideVisitPriority,
} from './queue.service';

export const queueRouter = Router();

const assignNextSchema = z.object({
  resourceId: z.string().min(1),
});

const overrideSchema = z.object({
  manualPriorityBoost: z.number().int().min(-100).max(300).optional(),
  urgency: z.nativeEnum(UrgencyLevel).optional(),
  reason: z.string().max(200).optional(),
});

queueRouter.get('/', async (_req, res, next) => {
  try {
    const state = await getLiveQueueState();
    res.json(state);
  } catch (err) {
    next(err);
  }
});

const eventsQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(10),
});

queueRouter.get('/events', async (req, res, next) => {
  try {
    const { page, limit } = eventsQuerySchema.parse(req.query);
    const events = await listQueueEvents(page, limit);
    res.json(events);
  } catch (err) {
    next(err);
  }
});

queueRouter.post('/assign-next', validateBody(assignNextSchema), async (req, res, next) => {
  try {
    const step = await assignNextForResource(req.body.resourceId);
    res.status(201).json(step);
  } catch (err) {
    next(err);
  }
});

queueRouter.post('/steps/:stepId/complete', async (req, res, next) => {
  try {
    const result = await completeStep(String(req.params.stepId));
    res.json(result);
  } catch (err) {
    next(err);
  }
});

queueRouter.patch('/visits/:visitId/override', validateBody(overrideSchema), async (req, res, next) => {
  try {
    const updated = await overrideVisitPriority(String(req.params.visitId), req.body);
    res.json(updated);
  } catch (err) {
    next(err);
  }
});

