import { z } from 'zod';

/** Upper bound on bundle size, to keep one settlement transaction viable. */
export const MAX_BUNDLE_KEYS = 20;

/** 10000 bps = 100%. A bundle may not be free, so the discount stops below it. */
export const MAX_DISCOUNT_BPS = 9999;

export const createBundleSchema = z.object({
   key_ids: z
      .array(z.string().min(1))
      .min(2, 'A bundle needs at least two keys')
      .max(MAX_BUNDLE_KEYS, `A bundle may hold at most ${MAX_BUNDLE_KEYS} keys`)
      .refine(
         (ids) => new Set(ids).size === ids.length,
         'key_ids must not contain duplicates'
      ),
   discount_bps: z.number().int().min(0).max(MAX_DISCOUNT_BPS),
   expiry_at: z
      .string()
      .datetime({ message: 'expiry_at must be an ISO 8601 timestamp' })
      .refine((value) => new Date(value) > new Date(), 'expiry_at must be in the future'),
});

export type CreateBundleBody = z.infer<typeof createBundleSchema>;

export const bundleIdParamSchema = z.object({ id: z.string().min(1) });
