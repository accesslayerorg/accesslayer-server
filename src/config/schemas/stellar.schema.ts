import { z } from 'zod';
import { optionalNonEmptyString } from './helpers';

/**
 * Stellar network: Horizon, Soroban RPC pool, and transaction submission.
 */
export const stellarSchema = z.object({
   STELLAR_NETWORK: z
      .enum(['testnet', 'mainnet'], {
         message:
            'STELLAR_NETWORK must be "testnet" or "mainnet". Set STELLAR_NETWORK in your .env file.',
      })
      .default('testnet'),
   STELLAR_HORIZON_URL: z
      .string()
      .url(
         'STELLAR_HORIZON_URL must be a valid URL (e.g. https://horizon-testnet.stellar.org)'
      )
      .default('https://horizon-testnet.stellar.org'),
   STELLAR_SOROBAN_RPC_URL: z
      .string()
      .url(
         'STELLAR_SOROBAN_RPC_URL must be a valid URL (e.g. https://soroban-testnet.stellar.org)'
      )
      .default('https://soroban-testnet.stellar.org'),
   // Comma-separated Soroban RPC endpoints for health-based failover (#1336).
   // Falls back to STELLAR_SOROBAN_RPC_URL when unset.
   SOROBAN_RPC_URLS: optionalNonEmptyString,
   RPC_POOL_PROBE_INTERVAL_MS: z.coerce.number().int().positive().default(15000),
   RPC_POOL_COOLDOWN_MS: z.coerce.number().int().positive().default(60000),
   RPC_POOL_MAX_LEDGER_LAG: z.coerce.number().int().nonnegative().default(5),
   RPC_POOL_ERROR_RATE_THRESHOLD: z.coerce.number().min(0).max(1).default(0.5),
   RPC_POOL_MIN_SAMPLES_FOR_ERROR_RATE: z.coerce.number().int().positive().default(5),
   RPC_POOL_HEDGE_DELAY_MS: z.coerce.number().int().positive().default(750),

   // Soroban contract interaction service (#899): submission retries with
   // exponential backoff, confirmation polling, and resolution events.
   SOROBAN_SUBMIT_MAX_ATTEMPTS: z.coerce
      .number()
      .int()
      .positive()
      .default(3),
   SOROBAN_SUBMIT_BASE_DELAY_MS: z.coerce
      .number()
      .int()
      .positive()
      .default(1000),
   SOROBAN_SUBMIT_MAX_DELAY_MS: z.coerce
      .number()
      .int()
      .positive()
      .default(15000),
   SOROBAN_POLL_INTERVAL_MS: z.coerce
      .number()
      .int()
      .positive()
      .default(5000),
   SOROBAN_POLL_TIMEOUT_MS: z.coerce
      .number()
      .int()
      .positive()
      .default(120000),
});
