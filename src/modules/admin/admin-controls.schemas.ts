// src/modules/admin/admin-controls.schemas.ts
import { z } from 'zod';
import { isValidStellarAddress } from './oracle-callers.schemas';

export const createVestingSchema = z.object({
   keyId: z.string({ required_error: 'keyId and startLedger are required' }).min(1, 'keyId and startLedger are required'),
   beneficiary: z
      .string({ required_error: 'Invalid beneficiary address' })
      .refine(isValidStellarAddress, 'Invalid beneficiary address'),
   totalKeys: z
      .number({ required_error: 'totalKeys must be a positive number' })
      .positive('totalKeys must be a positive number'),
   startLedger: z.coerce
      .number({ required_error: 'keyId and startLedger are required' })
      .refine(Number.isFinite, 'startLedger must be a valid number')
      .refine(n => n >= 0, 'startLedger must be a non-negative number'),
});

export const supplyCapSchema = z.object({
   cap: z.number().int().positive(),
});

export const circuitBreakerSchema = z.object({
   thresholdBps: z
      .number({ required_error: 'thresholdBps is required' })
      .int('thresholdBps must be an integer')
      .min(100, 'thresholdBps must be between 100 and 5000')
      .max(5000, 'thresholdBps must be between 100 and 5000'),
});
