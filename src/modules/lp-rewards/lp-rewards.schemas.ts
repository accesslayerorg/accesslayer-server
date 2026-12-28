import { z } from 'zod';

const STELLAR_ACCOUNT = /^G[A-Z2-7]{55}$/;
const LP_TOKENS = /^(?:0|[1-9]\d{0,30})(?:\.\d{1,7})?$/;

export const keyLpKeyParamsSchema = z.object({
   keyId: z.string().trim().min(1, 'keyId is required').max(128),
});

export const keyLpWalletParamsSchema = z.object({
   ...keyLpKeyParamsSchema.shape,
   wallet: z
      .string()
      .trim()
      .regex(STELLAR_ACCOUNT, 'wallet must be a Stellar account address'),
});

export const keyLpPositionRegistrationSchema = z.object({
   wallet: z
      .string()
      .trim()
      .regex(STELLAR_ACCOUNT, 'wallet must be a Stellar account address'),
   lpTokens: z
      .string()
      .trim()
      .regex(
         LP_TOKENS,
         'lpTokens must be a non-negative decimal with at most 7 decimal places'
      )
      .refine(
         value => /[1-9]/.test(value),
         'lpTokens must be greater than zero'
      ),
});

export type KeyLpWalletParams = z.infer<typeof keyLpWalletParamsSchema>;
export type KeyLpPositionRegistration = z.infer<
   typeof keyLpPositionRegistrationSchema
>;
