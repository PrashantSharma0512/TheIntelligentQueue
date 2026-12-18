import { Router } from 'express';
import { z } from 'zod';
import { validateBody } from '../../shared/middleware/validate';
import { runDisruptionScenario } from './disruptions.service';

export const disruptionsRouter = Router();

const simulateSchema = z.object({
  scenario: z.enum([
    'URGENT_ARRIVAL',
    'MORNING_RUSH',
    'DOCTOR_DELAY',
    'EQUIPMENT_DOWN',
    'LATE_ARRIVAL',
    'RESET_DEMO',
  ]),
});

disruptionsRouter.post('/simulate', validateBody(simulateSchema), async (req, res, next) => {
  try {
    const result = await runDisruptionScenario(req.body.scenario);
    res.json(result);
  } catch (err) {
    next(err);
  }
});

