import { z } from 'zod';
import { optionalNonEmptyString } from './helpers';

/**
 * Stellar network, Soroban RPC pool, on-chain contracts, and circuit-breaker
 * per-dependency overrides.
 */
export const stellarSchema = z.object({
   // Network selection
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
   RPC_POOL_PROBE_INTERVAL_MS: z.coerce
      .number()
      .int()
      .positive()
      .default(15000),
   RPC_POOL_COOLDOWN_MS: z.coerce.number().int().positive().default(60000),
   RPC_POOL_MAX_LEDGER_LAG: z.coerce.number().int().nonnegative().default(5),
   RPC_POOL_ERROR_RATE_THRESHOLD: z.coerce.number().min(0).max(1).default(0.5),
   RPC_POOL_MIN_SAMPLES_FOR_ERROR_RATE: z.coerce
      .number()
      .int()
      .positive()
      .default(5),
   RPC_POOL_HEDGE_DELAY_MS: z.coerce.number().int().positive().default(750),

   // Soroban contract interaction service (#899): submission retries with
   // exponential backoff, confirmation polling, and resolution events.
   SOROBAN_SUBMIT_MAX_ATTEMPTS: z.coerce.number().int().positive().default(3),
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
   SOROBAN_POLL_INTERVAL_MS: z.coerce.number().int().positive().default(5000),
   SOROBAN_POLL_TIMEOUT_MS: z.coerce.number().int().positive().default(120000),

   // On-chain contracts — each is optional; the feature it backs fails closed
   // when unset unless noted otherwise.

   // Circuit breaker contract (#987): holds per-key max_bps configuration.
   CIRCUIT_BREAKER_CONTRACT_ID: optionalNonEmptyString,
   CIRCUIT_BREAKER_CONFIG_CACHE_TTL_SECONDS: z.coerce
      .number()
      .int()
      .positive()
      .default(300),

   // Dynamic fee contract (#1055)
   DYNAMIC_FEE_CONTRACT_ID: optionalNonEmptyString,

   // Shared creator-keys contract (#1468). Key metadata, auction and
   // staking reads use it when a key has no registered contract of its
   // own. When neither is set, those reads use database state.
   CREATOR_KEYS_CONTRACT_ID: optionalNonEmptyString,

   // Nonce registry contract (#1039): on-chain single-use nonce registry.
   NONCE_REGISTRY_CONTRACT_ID: optionalNonEmptyString,
   NONCE_CACHE_TTL_SECONDS: z.coerce.number().int().positive().default(30),

   // LP position registry contract
   LP_CONTRACT_ID: optionalNonEmptyString,

   // Staking contract (#1086): live get_stake_rewards simulation calls.
   // When unset, accrued rewards degrade gracefully to '0'.
   STAKING_CONTRACT_ID: optionalNonEmptyString,

   // Invoice protocol adapters — unconfigured reads/execution fail closed.
   ISSUER_REPUTATION_CONTRACT_ID: optionalNonEmptyString,
   INVOICE_TRANSFER_CONTRACT_ID: optionalNonEmptyString,
   INVOICE_MARKET_CONTRACT_ID: optionalNonEmptyString,
   INVOICE_MARKET_ABI: optionalNonEmptyString,
   INVOICE_FRAUD_CONTRACT_ID: optionalNonEmptyString,
   INVOICE_TIMELOCK_CONTRACT_ID: optionalNonEmptyString,

   // Portfolio health score contract (get_health_score). Unset returns 503
   // from GET /investors/:wallet/health-score.
   PORTFOLIO_HEALTH_CONTRACT_ID: optionalNonEmptyString,

   // Key NFT badge minting trigger service (#1148). Both values must be set
   // before minting is enabled.
   BADGE_CONTRACT_ID: optionalNonEmptyString,
   BADGE_MINTER_SECRET: optionalNonEmptyString,

   // Lending vault health monitor and liquidation keeper. Both must be set
   // before liquidations are enabled.
   VAULT_LENDING_CONTRACT_ID: optionalNonEmptyString,
   LIQUIDATION_KEEPER_SECRET: optionalNonEmptyString,

   // Multi-tier circuit breaker global defaults (#726)
   CIRCUIT_BREAKER_FAILURE_THRESHOLD: z.coerce
      .number()
      .int()
      .positive()
      .default(5),
   CIRCUIT_BREAKER_RATE_THRESHOLD: z.coerce
      .number()
      .min(1)
      .max(100)
      .default(50),
   CIRCUIT_BREAKER_COOLDOWN_SECONDS: z.coerce
      .number()
      .int()
      .positive()
      .default(30),
   CIRCUIT_BREAKER_WINDOW_SECONDS: z.coerce
      .number()
      .int()
      .positive()
      .default(60),

   // Per-dependency overrides for Soroban RPC
   CIRCUIT_BREAKER_SOROBAN_RPC_FAILURE_THRESHOLD: z.coerce
      .number()
      .int()
      .positive()
      .optional(),
   CIRCUIT_BREAKER_SOROBAN_RPC_RATE_THRESHOLD: z.coerce
      .number()
      .min(1)
      .max(100)
      .optional(),
   CIRCUIT_BREAKER_SOROBAN_RPC_COOLDOWN_SECONDS: z.coerce
      .number()
      .int()
      .positive()
      .optional(),
   CIRCUIT_BREAKER_SOROBAN_RPC_WINDOW_SECONDS: z.coerce
      .number()
      .int()
      .positive()
      .optional(),

   // Per-dependency overrides for Horizon
   CIRCUIT_BREAKER_HORIZON_FAILURE_THRESHOLD: z.coerce
      .number()
      .int()
      .positive()
      .optional(),
   CIRCUIT_BREAKER_HORIZON_RATE_THRESHOLD: z.coerce
      .number()
      .min(1)
      .max(100)
      .optional(),
   CIRCUIT_BREAKER_HORIZON_COOLDOWN_SECONDS: z.coerce
      .number()
      .int()
      .positive()
      .optional(),
   CIRCUIT_BREAKER_HORIZON_WINDOW_SECONDS: z.coerce
      .number()
      .int()
      .positive()
      .optional(),

   // Per-dependency overrides for Redis
   CIRCUIT_BREAKER_REDIS_FAILURE_THRESHOLD: z.coerce
      .number()
      .int()
      .positive()
      .optional(),
   CIRCUIT_BREAKER_REDIS_RATE_THRESHOLD: z.coerce
      .number()
      .min(1)
      .max(100)
      .optional(),
   CIRCUIT_BREAKER_REDIS_COOLDOWN_SECONDS: z.coerce
      .number()
      .int()
      .positive()
      .optional(),
   CIRCUIT_BREAKER_REDIS_WINDOW_SECONDS: z.coerce
      .number()
      .int()
      .positive()
      .optional(),

   // Per-dependency overrides for Database
   CIRCUIT_BREAKER_DATABASE_FAILURE_THRESHOLD: z.coerce
      .number()
      .int()
      .positive()
      .optional(),
   CIRCUIT_BREAKER_DATABASE_RATE_THRESHOLD: z.coerce
      .number()
      .min(1)
      .max(100)
      .optional(),
   CIRCUIT_BREAKER_DATABASE_COOLDOWN_SECONDS: z.coerce
      .number()
      .int()
      .positive()
      .optional(),
   CIRCUIT_BREAKER_DATABASE_WINDOW_SECONDS: z.coerce
      .number()
      .int()
      .positive()
      .optional(),
});
