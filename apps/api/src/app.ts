import cors from 'cors';
import express from 'express';
import helmet from 'helmet';
import { analyticsRouter } from './modules/analytics/analytics.routes';
import { disruptionsRouter } from './modules/disruptions/disruptions.routes';
import { queueRouter } from './modules/queue/queue.routes';
import { resourcesRouter } from './modules/resources/resources.routes';
import { visitsRouter } from './modules/visits/visits.routes';
import { env } from './shared/config/env';
import { prisma } from './shared/db/prisma';
import { errorHandler } from './shared/middleware/errorHandler';
import { createRateLimiter } from './shared/middleware/rateLimiter';
import { requestLogger } from './shared/middleware/requestLogger';

export function createApp() {
  const app = express();

  app.use(helmet());
  app.use(
    cors({
      origin: env.CORS_ORIGINS.length === 1 ? env.CORS_ORIGINS[0] : env.CORS_ORIGINS,
    }),
  );
  app.use(express.json({ limit: '100kb' }));
  app.use(requestLogger);
  app.use('/api', createRateLimiter({ windowMs: 60_000, maxRequests: 300 }));

  app.get('/health', async (_req, res) => {
    try {
      await prisma.$queryRaw`SELECT 1`;
      res.json({
        status: 'ok',
        service: 'intelligent-queue-api',
        db: 'connected',
        uptimeSec: Math.round(process.uptime()),
      });
    } catch {
      res.status(503).json({
        status: 'degraded',
        service: 'intelligent-queue-api',
        db: 'disconnected',
      });
    }
  });

  app.use('/api/queue', queueRouter);
  app.use('/api/visits', visitsRouter);
  app.use('/api/resources', resourcesRouter);
  app.use('/api/disruptions', disruptionsRouter);
  app.use('/api/analytics', analyticsRouter);

  app.use((_req, res) => {
    res.status(404).json({ error: 'Route not found' });
  });

  app.use(errorHandler);

  return app;
}

