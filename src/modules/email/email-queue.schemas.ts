// src/modules/email/email-queue.schemas.ts
import { z } from 'zod';
import {
   DEFAULT_PAGE_SIZE,
   MAX_PAGE_SIZE,
   MIN_PAGE_SIZE,
} from '../../constants/pagination.constants';

export const emailStatusSchema = z.enum([
   'PENDING',
   'PROCESSING',
   'SENT',
   'FAILED',
]);

export const listEmailsQuerySchema = z.object({
   status: emailStatusSchema.optional(),
   limit: z.coerce
      .number()
      .int()
      .min(MIN_PAGE_SIZE)
      .transform(v => Math.min(v, MAX_PAGE_SIZE))
      .default(DEFAULT_PAGE_SIZE),
   cursor: z.string().trim().min(1).optional(),
});

export const replayEmailParamsSchema = z.object({
   id: z.string().trim().min(1, 'Email message id is required'),
});

export type ListEmailsQuery = z.infer<typeof listEmailsQuerySchema>;
export type EmailDeliveryStatusValue = z.infer<typeof emailStatusSchema>;
