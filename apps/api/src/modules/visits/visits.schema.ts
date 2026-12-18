import { UrgencyLevel, VisitType } from '@prisma/client';
import { z } from 'zod';

export const createVisitSchema = z.object({
  patientName: z.string().trim().min(2).max(100),
  patientAge: z.number().int().min(0).max(120),
  visitType: z.nativeEnum(VisitType),
  urgency: z.nativeEnum(UrgencyLevel).default(UrgencyLevel.ROUTINE),
  scheduledAt: z.string().datetime().nullable().optional(),
  testCodes: z.array(z.string().min(1)).min(1).max(6),
  // When true and >=2 tests are selected, the final test (e.g. Consultation) waits for all earlier tests
  finalStepDependsOnPrevious: z.boolean().default(true),
  notes: z.string().max(300).optional(),
});

export const updateVisitStatusSchema = z.object({
  action: z.enum(['MARK_NO_SHOW', 'MARK_RETURNED', 'CANCEL']),
});

