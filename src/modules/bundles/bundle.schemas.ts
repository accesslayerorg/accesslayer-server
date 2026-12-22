import { z } from 'zod';

export const createBundleSchema = z.object({
   key_ids: z
      .array(z.string().min(1).max(128))
      .min(2)
      .max(10)
      .refine(
         ids => new Set(ids).size === ids.length,
         'Duplicate key IDs are not allowed'
      ),
   discount_bps: z.number().int().min(0).max(10_000),
   expiry_at: z
      .string()
      .datetime({ offset: true })
      .transform(value => new Date(value)),
});

export const purchaseBundleSchema = z.object({
   transaction_xdr: z.string().min(1).max(100_000),
});
