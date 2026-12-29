import { z } from 'zod';
import { StellarAddressSchema } from '../wallet/wallet.schemas';

export const MAX_VESTING_DURATION_SECONDS = 10 * 365 * 24 * 60 * 60; // 10 years
export const MAX_VESTING_AMOUNT = 10n ** 38n - 1n;

const cliffAtSchema = z
   .union([z.string().min(1, 'cliff_at is required'), z.number().finite()])
   .transform((value, ctx) => {
      let date: Date;
      if (typeof value === 'number') {
         date = new Date(value * 1000);
      } else if (/^\d+$/.test(value.trim())) {
         date = new Date(Number(value.trim()) * 1000);
      } else {
         date = new Date(value);
      }
      if (Number.isNaN(date.getTime())) {
         ctx.addIssue({
            code: z.ZodIssueCode.custom,
            message:
               'cliff_at must be a valid ISO-8601 date or Unix timestamp in seconds',
         });
         return z.NEVER;
      }
      return date;
   });

const totalAmountSchema = z
   .union([
      z
         .string()
         .regex(/^\d+$/, 'total_amount must be a positive integer string'),
      z.number().int('total_amount must be an integer'),
   ])
   .transform(value => {
      const text = typeof value === 'number' ? value.toString() : value;
      return BigInt(text);
   })
   .refine(value => value > 0n, 'total_amount must be greater than 0')
   .refine(
      value => value <= MAX_VESTING_AMOUNT,
      'total_amount exceeds the supported precision'
   );

const durationSecondsSchema = z
   .union([
      z.string().regex(/^\d+$/, 'duration_seconds must be a positive integer'),
      z.number().int('duration_seconds must be an integer'),
   ])
   .transform(value => Number(value))
   .refine(value => value > 0, 'duration_seconds must be greater than 0')
   .refine(
      value => value <= MAX_VESTING_DURATION_SECONDS,
      `duration_seconds must not exceed ${MAX_VESTING_DURATION_SECONDS} seconds`
   );

export const createKeyVestingBodySchema = z.object({
   wallet: StellarAddressSchema,
   total_amount: totalAmountSchema,
   cliff_at: cliffAtSchema,
   duration_seconds: durationSecondsSchema,
});

export type CreateKeyVestingBody = z.infer<typeof createKeyVestingBodySchema>;
