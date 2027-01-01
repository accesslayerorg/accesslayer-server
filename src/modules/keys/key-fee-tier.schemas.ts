import { z } from 'zod';
import { StellarAddressSchema } from '../wallets/wallet.schemas';

/**
 * Query parameters for GET /v1/keys/:keyId/fee-tier (#1534).
 * `wallet` identifies the trading wallet whose 24h volume is evaluated.
 */
export const keyFeeTierQuerySchema = z.object({
   wallet: StellarAddressSchema,
});

export type KeyFeeTierQuery = z.infer<typeof keyFeeTierQuerySchema>;
