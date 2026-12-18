import { Router } from 'express';
import { getAnalyticsSummary } from './analytics.service';

export const analyticsRouter = Router();

analyticsRouter.get('/summary', async (_req, res, next) => {
  try {
    const summary = await getAnalyticsSummary();
    res.json(summary);
  } catch (err) {
    next(err);
  }
});

