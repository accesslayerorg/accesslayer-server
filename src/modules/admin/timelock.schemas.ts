// src/modules/admin/timelock.schemas.ts
import { z } from 'zod';
import { isValidStellarAddress } from './oracle-callers.schemas';

export const TIMELOCK_DELAY_MS = 48 * 60 * 60 * 1000; // 48 hours

export const timelockProposeSchema = z.object({
   changeType: z.string().min(1),
   payload: z.record(z.unknown()),
});

export const protocolFeeSchema = z.object({
   feeBps: z
      .number({ required_error: 'feeBps must be between 0 and 1000' })
      .min(0, 'feeBps must be between 0 and 1000')
      .max(1000, 'feeBps must be between 0 and 1000'),
   treasuryAddress: z
      .string({ required_error: 'Invalid treasury address' })
      .refine(isValidStellarAddress, 'Invalid treasury address'),
});

export const lockupDurationSchema = z.object({
   durationSeconds: z
      .number({ required_error: 'durationSeconds is required' })
      .int('durationSeconds must be an integer')
      .min(3600, 'durationSeconds must be between 3600 and 604800')
      .max(604800, 'durationSeconds must be between 3600 and 604800'),
});
