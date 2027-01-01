import { z } from 'zod';
import { StellarAddressSchema } from '../wallets/wallet.schemas';

/**
 * Validates a wallet address: must start with 'G' and be 30-70 alphanumeric chars.
 */
export const WalletAddressParamSchema = z
   .string()
   .min(1, 'Wallet address is required')
   .max(100, 'Invalid wallet address format')
   .regex(/^G[A-Za-z0-9]{30,70}$/, 'Invalid wallet address format');

/**
 * Validation schema for GET /keys/:keyId/whitelist query or path parameters.
 */
export const GetWhitelistStatusQuerySchema = z.object({
   wallet: WalletAddressParamSchema,
});

export type GetWhitelistStatusQuery = z.infer<
   typeof GetWhitelistStatusQuerySchema
>;

/**
 * Response schema for whitelist status.
 */
export const WhitelistStatusResponseSchema = z.object({
   is_whitelisted: z.boolean(),
   whitelist_mode_enabled: z.boolean(),
   whitelistEnabled: z.boolean().optional(),
   isApproved: z.boolean().optional(),
});

export type WhitelistStatusResponse = z.infer<
   typeof WhitelistStatusResponseSchema
>;

/** Max wallets accepted by one bulk-add or bulk-check request. */
export const WHITELIST_BULK_ADD_MAX = 100;

/**
 * Body for POST /keys/:key_id/whitelist/check.
 * Bulk checks whitelist status for up to 100 wallets.
 */
export const CheckWhitelistBodySchema = z.object({
   wallets: z
      .array(WalletAddressParamSchema)
      .min(1, 'At least one wallet is required')
      .max(
         WHITELIST_BULK_ADD_MAX,
         `At most ${WHITELIST_BULK_ADD_MAX} wallets can be checked per request`
      ),
});

export type CheckWhitelistBody = z.infer<typeof CheckWhitelistBodySchema>;

/**
 * Body for POST /keys/:keyId/whitelist. Accepts an array so creators can
 * bulk-add; duplicates within the request are collapsed.
 */
export const AddWhitelistBodySchema = z.object({
   wallets: z
      .array(StellarAddressSchema)
      .min(1, 'At least one wallet is required')
      .max(
         WHITELIST_BULK_ADD_MAX,
         `At most ${WHITELIST_BULK_ADD_MAX} wallets can be added per request`
      )
      .transform(wallets => Array.from(new Set(wallets))),
});

export type AddWhitelistBody = z.infer<typeof AddWhitelistBodySchema>;

/** Params for DELETE /keys/:keyId/whitelist/:wallet. */
export const RemoveWhitelistParamsSchema = z.object({
   keyId: z.string().min(1),
   wallet: StellarAddressSchema,
});

/** Application lifecycle states stored in key_whitelist_applications. */
export const WHITELIST_APPLICATION_STATUSES = [
   'pending',
   'approved',
   'rejected',
] as const;
export type WhitelistApplicationStatus =
   (typeof WHITELIST_APPLICATION_STATUSES)[number];

export const WHITELIST_APPLICATION_MESSAGE_MAX = 500;
export const WHITELIST_APPLICATION_REASON_MAX = 500;
export const WHITELIST_APPLICATIONS_MAX_PAGE_SIZE = 100;

/** Body for POST /keys/:keyId/whitelist/apply. */
export const ApplyWhitelistBodySchema = z.object({
   wallet: StellarAddressSchema.optional(),
   message: z
      .string()
      .trim()
      .max(
         WHITELIST_APPLICATION_MESSAGE_MAX,
         `Message must be at most ${WHITELIST_APPLICATION_MESSAGE_MAX} characters`
      )
      .optional(),
});

/** Query for GET /keys/:keyId/whitelist/applications. */
export const ListWhitelistApplicationsQuerySchema = z.object({
   page: z.coerce.number().int().min(1).default(1),
   pageSize: z.coerce
      .number()
      .int()
      .min(1)
      .max(WHITELIST_APPLICATIONS_MAX_PAGE_SIZE)
      .default(20),
});

/** Params for approve/reject endpoints. */
export const ReviewWhitelistApplicationParamsSchema = z.object({
   keyId: z.string().min(1),
   wallet: StellarAddressSchema,
});

/** Body for POST .../applications/:wallet/reject. */
export const RejectWhitelistApplicationBodySchema = z.object({
   reason: z
      .string()
      .trim()
      .max(
         WHITELIST_APPLICATION_REASON_MAX,
         `Reason must be at most ${WHITELIST_APPLICATION_REASON_MAX} characters`
      )
      .optional(),
});
