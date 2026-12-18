import { VisitStatus } from '@prisma/client';
import { Router } from 'express';
import { z } from 'zod';
import { validateBody } from '../../shared/middleware/validate';
import { createVisitSchema, updateVisitStatusSchema } from './visits.schema';
import { createVisit, listVisits, updateVisitStatus } from './visits.service';

export const visitsRouter = Router();

const listQuerySchema = z.object({
  status: z.nativeEnum(VisitStatus).optional(),
  search: z.string().max(100).optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

visitsRouter.get('/', async (req, res, next) => {
  try {
    const query = listQuerySchema.parse(req.query);
    const visits = await listVisits(query);
    res.json(visits);
  } catch (err) {
    next(err);
  }
});

visitsRouter.post('/', validateBody(createVisitSchema), async (req, res, next) => {
  try {
    const visit = await createVisit(req.body);
    res.status(201).json(visit);
  } catch (err) {
    next(err);
  }
});

visitsRouter.patch('/:visitId/status', validateBody(updateVisitStatusSchema), async (req, res, next) => {
  try {
    const updated = await updateVisitStatus(String(req.params.visitId), req.body.action);
    res.json(updated);
  } catch (err) {
    next(err);
  }
});

