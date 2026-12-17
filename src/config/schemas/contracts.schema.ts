import { z } from 'zod';
import { booleanCoerce, optionalNonEmptyString } from './helpers';

/**
 * On-chain contracts: circuit breakers, limit orders, LP rewards, staking,
 * lending vault, NFT badges, invoice protocol, nonce registry, and oracles.
 */
export const contractsSchema = z.object({
   // Circuit breaker (#987): deployed contract id holding the per-key
   // max_bps configuration, and the TTL (seconds) for the cached contract
   // read. Defaults to a 5-minute refresh window.
   CIRCUIT_BREAKER_CONTRACT_ID: optionalNonEmptyString,
   CIRCUIT_BREAKER_CONFIG_CACHE_TTL_SECONDS: z.coerce
      .number()
      .int()
      .positive()
      .default(300),

   // Key price velocity circuit breaker (#1195): after each indexed trade
   // the key is paused when its price moved more than this percentage, in
   // either direction, against the price WINDOW_SIZE trades earlier.
   KEY_PRICE_VELOCITY_THRESHOLD_PCT: z.coerce
      .number()
      .positive()
      .default(50),
   KEY_PRICE_VELOCITY_WINDOW_SIZE: z.coerce
      .number()
      .int()
      .min(1)
      .max(500)
      .default(10),

   // Key content gate config cache (#1150)
   GATE_CONFIG_CACHE_TTL_SECONDS: z.coerce
      .number()
      .int()
      .positive()
      .default(60),

   // Dynamic fee contract (#1055)
   DYNAMIC_FEE_CONTRACT_ID: optionalNonEmptyString,

   // Nonce registry contract (#1039): deployed contract id holding the
   // on-chain single-use nonce registry, and short TTL for cached nonces.
   NONCE_REGISTRY_CONTRACT_ID: optionalNonEmptyString,
   NONCE_CACHE_TTL_SECONDS: z.coerce.number().int().positive().default(30),

   // LP position registry contract
   LP_CONTRACT_ID: optionalNonEmptyString,

   // Key LP reward accrual (#1196): share of each key's trading volume, in
   // basis points, that funds its LP reward pool. The hourly accrual job
   // distributes the pool pro-rata by lp_tokens; it catches up at most
   // LP_REWARD_ACCRUAL_MAX_CATCHUP_EPOCHS missed epochs per key per run.
   LP_FEE_BPS: z.coerce.number().int().min(0).max(10_000).default(30),
   LP_REWARD_ACCRUAL_ENABLED: booleanCoerce.default(true),
   LP_REWARD_ACCRUAL_MAX_CATCHUP_EPOCHS: z.coerce
      .number()
      .int()
      .positive()
      .default(24),

   // Staking contract (#1086): deployed staking contract used for live
   // get_stake_rewards simulation calls. When unset, accrued rewards
   // degrade gracefully to '0' rather than failing.
   STAKING_CONTRACT_ID: optionalNonEmptyString,

   // Invoice protocol adapters. Unconfigured reads/execution fail closed.
   ISSUER_REPUTATION_CONTRACT_ID: optionalNonEmptyString,
   INVOICE_TRANSFER_CONTRACT_ID: optionalNonEmptyString,
   INVOICE_MARKET_CONTRACT_ID: optionalNonEmptyString,
   INVOICE_MARKET_ABI: optionalNonEmptyString,
   INVOICE_FRAUD_CONTRACT_ID: optionalNonEmptyString,
   INVOICE_TIMELOCK_CONTRACT_ID: optionalNonEmptyString,

   // Portfolio health score contract (get_health_score). Unset fails the
   // /investors/:wallet/health-score read closed with 503.
   PORTFOLIO_HEALTH_CONTRACT_ID: optionalNonEmptyString,

   // Limit-order keeper: required profit over simulated network fee.
   ORDER_KEEPER_PROFIT_MARGIN_BPS: z.coerce
      .number()
      .int()
      .nonnegative()
      .safe()
      .default(1000),

   // Key NFT badge minting trigger service (#1148). Minting is disabled
   // until both the contract id and the server minter secret are set.
   BADGE_CONTRACT_ID: optionalNonEmptyString,
   BADGE_MINTER_SECRET: optionalNonEmptyString,
   // Single-swap size (XLM) that earns the WHALE_HOLDER badge.
   BADGE_WHALE_THRESHOLD_XLM: z.coerce.number().positive().default(10000),
   // Continuous hold (days) that earns the DIAMOND_HANDS badge.
   BADGE_HOLD_MILESTONE_DAYS: z.coerce
      .number()
      .int()
      .positive()
      .default(365),
   // Highest leaderboard rank (inclusive) that earns the TOP_TRADER badge.
   BADGE_TOP_TRADER_MAX_RANK: z.coerce.number().int().positive().default(10),
   // Max mint attempts before a transient failure is treated as terminal.
   BADGE_MINT_MAX_ATTEMPTS: z.coerce.number().int().positive().default(3),

   // Lending vault health monitor and liquidation keeper. Liquidations stay
   // disabled until the contract id and keeper secret are both set.
   VAULT_HEALTH_MONITOR_ENABLED: booleanCoerce.default(true),
   VAULT_LIQUIDATION_KEEPER_ENABLED: booleanCoerce.default(true),
   VAULT_LENDING_CONTRACT_ID: optionalNonEmptyString,
   LIQUIDATION_KEEPER_SECRET: optionalNonEmptyString,

   // Creator key on-chain metadata sync (#986)
   METADATA_STALENESS_THRESHOLD_MS: z.coerce
      .number()
      .int()
      .positive()
      .default(10 * 60 * 1000), // 10 minutes

   // Multi-tier circuit breaker configuration (#726)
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

   // Per-dependency overrides for Database connection pool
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
