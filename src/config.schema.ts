import { z } from 'zod';
import { servicesSchema } from './config/services.schema';

/**
 * Centralized Zod schema for all environment variables.
 *
 * Configuration Source Precedence (highest to lowest):
 * 1. Environment Variables (.env file or system environment)
 * 2. Schema Defaults (defined in domain sub-schemas under src/config/)
 * 3. Validation Failure (startup fails if a required field is missing)
 *
 * Domain sub-schemas:
 *   src/config/server.schema.ts       — HTTP server, URLs, body limits
 *   src/config/auth.schema.ts         — JWT, Google OAuth, VAPID
 *   src/config/database.schema.ts     — PostgreSQL connection and pool
 *   src/config/redis.schema.ts        — Redis connection and cache
 *   src/config/services.schema.ts     — Gmail, Cloudinary, Paystack, Pinata
 *   src/config/stellar.schema.ts      — Stellar network, Soroban, contracts
 *   src/config/protocol.schema.ts     — Trading rules, referrals, governance
 *   src/config/indexer.schema.ts      — Indexer pipeline and leaderboard
 *   src/config/jobs.schema.ts         — Background jobs and cron schedules
 *   src/config/observability.schema.ts — Logging, SSE, webhooks, query cost
 *
 * Extracted into its own module so tests can validate the schema in isolation
 * (via `.safeParse()`) without triggering the eager `envSchema.parse(process.env)`
 * side-effect in `config.ts`.
 *
 * See docs/configuration.md for complete documentation.
 * See docs/CONFIG_SOURCE_PRECEDENCE.md for visual reference.
 * See docs/ENVIRONMENT_VARIABLES.md for the full variable reference.
 */
/**
 * Helper to correctly coerce boolean strings from environment variables.
 * Zod's default z.coerce.boolean() returns true for any non-empty string,
 * including "false" and "0", which is usually not what we want for .env files.
 */
const booleanCoerce = z.preprocess(val => {
   if (typeof val === 'string') {
      const lower = val.toLowerCase();
      if (lower === 'true' || lower === '1') return true;
      if (lower === 'false' || lower === '0') return false;
   }
   return val;
}, z.coerce.boolean());

const optionalNonEmptyString = z.preprocess(val => {
   if (typeof val === 'string' && val.trim().length === 0) {
      return undefined;
   }

   return val;
}, z.string().min(1).optional());

export const envSchema = z
   .object({
      PORT: z.coerce.number().default(3000),
      // Inbound HTTP server timeouts, in milliseconds. Keep the keep-alive
      // timeout above the default 60-second load-balancer idle timeout.
      HTTP_REQUEST_TIMEOUT_MS: z.coerce
         .number()
         .int()
         .positive()
         .default(120_000),
      HTTP_HEADERS_TIMEOUT_MS: z.coerce
         .number()
         .int()
         .positive()
         .default(60_000),
      HTTP_KEEP_ALIVE_TIMEOUT_MS: z.coerce
         .number()
         .int()
         .positive()
         .default(65_000),
      MODE: z
         .enum(['development', 'production', 'test'])
         .default('development'),
      DATABASE_URL: z
         .string()
         .min(1, 'DATABASE_URL is required in the environment variables'),
      NODE_ID: z.string().default('node-local'),

      GMAIL_USER: z.string(),
      GMAIL_APP_PASSWORD: z.string(),
      // Google OAuth
      GOOGLE_CLIENT_ID: z
         .string()
         .min(1, 'GOOGLE_CLIENT_ID is required for Google OAuth'),
      GOOGLE_CLIENT_SECRET: z
         .string()
         .min(1, 'GOOGLE_CLIENT_SECRET is required for Google OAuth'),

      // URLs
      BACKEND_URL: z.string().url(),
      FRONTEND_URL: z
         .string()
         .url('FRONTEND_URL must be a valid URL')
         .min(1, 'FRONTEND_URL is required'),
      // Public origin of the website, used for absolute sitemap and robots.txt URLs
      PUBLIC_SITE_URL: z
         .string()
         .url('PUBLIC_SITE_URL must be a valid URL')
         .min(1, 'PUBLIC_SITE_URL is required'),

      // Cloudinary
      CLOUDINARY_CLOUD_NAME: z
         .string()
         .min(1, 'CLOUDINARY_CLOUD_NAME is required for image uploads'),
      CLOUDINARY_API_KEY: z
         .string()
         .min(1, 'CLOUDINARY_API_KEY is required for image uploads'),
      CLOUDINARY_API_SECRET: z
         .string()
         .min(1, 'CLOUDINARY_API_SECRET is required for image uploads'),

      PAYSTACK_SECRET_KEY: z
         .string()
         .min(1, 'PAYSTACK_SECRET_KEY is required for payment processing'),
      PAYSTACK_PUBLIC_KEY: optionalNonEmptyString,
      VAPID_PUBLIC_KEY: optionalNonEmptyString,
      VAPID_PRIVATE_KEY: optionalNonEmptyString,
      VAPID_SUBJECT: optionalNonEmptyString,
      ENABLE_RESPONSE_TIMING: booleanCoerce.default(true),
      API_VERSION: z.string().default('1.0.0'),
      ENABLE_API_VERSION_HEADER: booleanCoerce.default(true),
      ENABLE_SCHEMA_VERSION_HEADER: booleanCoerce.default(true),
      ENABLE_REQUEST_LOGGING: booleanCoerce.default(true),
      DB_QUERY_TIMEOUT_MS: z.coerce.number().default(5000),
      DB_POOL_WAIT_WARN_MS: z.coerce.number().int().positive().default(2000),
      DB_POOL_WAIT_ERROR_MS: z.coerce.number().int().positive().default(5000),
      WEBHOOK_MAX_PER_CREATOR: z.coerce.number().int().positive().default(5),
      WEBHOOK_RETRY_MAX_ATTEMPTS: z.coerce.number().int().positive().default(3),
      // Token rescues above this amount (base units) send one alert. Unset disables alerts (#1271).
      TOKEN_RESCUE_ALERT_THRESHOLD: optionalNonEmptyString,
      // Ledgers after a protocol pause before escape redemptions open (#1265).
      PROTOCOL_ESCAPE_DELAY_LEDGERS: z.coerce
         .number()
         .int()
         .nonnegative()
         .default(17280),

      APP_SECRET: z
         .string()
         .min(32, 'APP_SECRET should be at least 32 characters')
         .default('accesslayer_default_development_secret_key_32_bytes_long'),

      // JWT auth
      JWT_SECRET: z
         .string()
         .min(32, 'JWT_SECRET should be at least 32 characters')
         .default('accesslayer_default_development_jwt_secret_key_32_bytes'),
      JWT_ISSUER: z.string().default('accesslayer-server'),
      JWT_AUDIENCE: z.string().default('accesslayer-server'),
      JWT_EXPIRES_IN: z.string().default('15m'),
      JWT_ACCESS_TOKEN_TTL_SECONDS: z.coerce
         .number()
         .int()
         .positive()
         .default(900),

      // Redis cache
      REDIS_URL: z.string().default('redis://localhost:6379'),
      ENABLE_REDIS_CACHE: booleanCoerce.default(true),

      // Dedicated authentication rate limits (#1463): stricter than the global
      // appRateLimit and shared across instances via Redis. Limits are keyed
      // per IP and, when present, per account/email or wallet.
      AUTH_RATE_LIMIT_WINDOW_MS: z.coerce
         .number()
         .int()
         .positive()
         .default(15 * 60 * 1000),
      AUTH_RATE_LIMIT_MAX: z.coerce.number().int().positive().default(20),
      AUTH_RATE_LIMIT_ACCOUNT_MAX: z.coerce
         .number()
         .int()
         .positive()
         .default(10),
      AUTH_RATE_LIMIT_VIOLATION_LOG_THRESHOLD: z.coerce
         .number()
         .int()
         .positive()
         .default(3),

      // Key trade lockup
      LOCKUP_DURATION_SECONDS: z.coerce.number().int().nonnegative().default(0),

      // Staking lock period options (#881): comma-separated `name=seconds`
      // pairs. Clients pick one by name when staking; the lock expires
      // `seconds` after the stake is created.
      STAKING_LOCK_PERIOD_OPTIONS: z
         .string()
         .default(
            'flexible=0,30d=2592000,90d=7776000,180d=15552000,365d=31536000'
         ),

      // Protocol revenue distribution (#883): length of each distribution
      // cycle in days. Trading fees are aggregated into a pool per cycle and
      // claimed proportionally to stake weight (see src/modules/revenue).
      REVENUE_DISTRIBUTION_CYCLE_DAYS: z.coerce
         .number()
         .int()
         .positive()
         .default(7),

      // Referral programme (#910): share of a referred wallet's first trade
      // paid to the referrer, in basis points (500 = 5%). Paid once per
      // referee, on their first trade only (see src/modules/referrals).
      REFERRAL_REWARD_BPS: z.coerce.number().int().nonnegative().default(500),

      // Referral abuse detection (#1241): comma-separated Stellar addresses
      // of known high-volume funders (exchange or anchor hot wallets). Wallets
      // funded by these accounts are not treated as sharing a funding source
      // or forming a sybil cluster, since many unrelated users share them.
      REFERRAL_ABUSE_FUNDER_ALLOWLIST: optionalNonEmptyString,

      // 2-of-3 admin multisig set for key deprecation (#882). Comma-separated
      // Stellar addresses of the admin quorum. When unset, deprecation still
      // requires two distinct valid admin signatures but no allowlist is
      // enforced (development default).
      ADMIN_MULTISIG_WALLETS: optionalNonEmptyString,

      // Leaderboard volume
      LEADERBOARD_VOLUME_WINDOW_DAYS: z.coerce
         .number()
         .int()
         .positive()
         .default(7),
      LEADERBOARD_VOLUME_CACHE_TTL_SECONDS: z.coerce
         .number()
         .int()
         .positive()
         .default(300),

      INDEXER_JITTER_FACTOR: z.coerce.number().min(0).max(1).default(0.1),
      BACKGROUND_JOB_LOCK_TTL_MS: z.coerce
         .number()
         .int()
         .positive()
         .default(300000),
      SLOW_QUERY_THRESHOLD_MS: z.coerce.number().int().positive().default(500),
      CREATOR_LIST_SLOW_QUERY_THRESHOLD_MS: z.coerce
         .number()
         .int()
         .positive()
         .default(500),
      INDEXER_CURSOR_STALE_AGE_WARNING_MS: z.coerce
         .number()
         .int()
         .positive()
         .default(300000),
      INDEXER_HEARTBEAT_STALE_THRESHOLD_MS: z.coerce
         .number()
         .positive()
         .default(300000),
      // Ledger gap detection (#1466): warn and report a gap when the last
      // indexed ledger is more than this many ledgers behind the network head.
      INDEXER_LEDGER_GAP_THRESHOLD_LEDGERS: z.coerce
         .number()
         .int()
         .nonnegative()
         .default(50),

      // Indexer feature flags
      ENABLE_INDEXER_DEDUPE: booleanCoerce.default(true),
      ENABLE_INDEXER_DLQ: booleanCoerce.default(true),
      ENABLE_INDEXER_CURSOR_STALENESS_WARNING: booleanCoerce.default(true),

      // Stellar auth — optional server keypair secret used for SEP-10 challenge
      // signing. When absent the server falls back to an ephemeral random keypair.
      STELLAR_AUTH_SECRET: optionalNonEmptyString,

      // Stellar network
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
      RPC_POOL_ERROR_RATE_THRESHOLD: z.coerce
         .number()
         .min(0)
         .max(1)
         .default(0.5),
      RPC_POOL_MIN_SAMPLES_FOR_ERROR_RATE: z.coerce
         .number()
         .int()
         .positive()
         .default(5),
      RPC_POOL_HEDGE_DELAY_MS: z.coerce.number().int().positive().default(750),

      // Limit-order keeper: required profit over simulated network fee.
      ORDER_KEEPER_PROFIT_MARGIN_BPS: z.coerce
         .number()
         .int()
         .nonnegative()
         .safe()
         .default(1000),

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

      // Admin webhook for key circuit breaker trigger notifications (#1532).
      CIRCUIT_BREAKER_ALERT_WEBHOOK_URL:
         servicesSchema.shape.CIRCUIT_BREAKER_ALERT_WEBHOOK_URL,

      // Key content gate config cache (#1150)
      GATE_CONFIG_CACHE_TTL_SECONDS: z.coerce
         .number()
         .int()
         .positive()
         .default(60),

      // Dynamic fee contract (#1055)
      DYNAMIC_FEE_CONTRACT_ID: optionalNonEmptyString,

      // Shared creator-keys contract (#1468). Key metadata, auction and
      // staking reads use it when a key has no registered contract of its
      // own. When neither is set, those reads use database state.
      CREATOR_KEYS_CONTRACT_ID: optionalNonEmptyString,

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

      // Social metadata sync (Pinata gateway used to resolve avatar CIDs)
      PINATA_GATEWAY_URL: z
         .string()
         .url(
            'PINATA_GATEWAY_URL must be a valid URL (e.g. https://gateway.pinata.cloud/ipfs)'
         )
         .default('https://gateway.pinata.cloud/ipfs'),

      // Ownership snapshot cleanup job
      OWNERSHIP_SNAPSHOT_TABLE_NAME: z
         .string()
         .min(1)
         .default('creator_ownership_snapshots'),
      OWNERSHIP_SNAPSHOT_CLEANUP_DRY_RUN: z.coerce.boolean().default(true),
      OWNERSHIP_SNAPSHOT_RETENTION_DAYS: z.coerce
         .number()
         .int()
         .positive()
         .default(30),
      OWNERSHIP_SNAPSHOT_CLEANUP_ENABLED: z.coerce.boolean().default(false),
      OWNERSHIP_SNAPSHOT_CLEANUP_INTERVAL_MINUTES: z.coerce
         .number()
         .int()
         .positive()
         .default(60),

      // Price history cleanup job (#893) — prunes creator_price_history rows
      // older than the retention window so TWAP/range queries stay fast.
      PRICE_HISTORY_RETENTION_DAYS: z.coerce
         .number()
         .int()
         .positive()
         .default(30),
      PRICE_HISTORY_CLEANUP_ENABLED: z.coerce.boolean().default(true),
      PRICE_HISTORY_CLEANUP_INTERVAL_MINUTES: z.coerce
         .number()
         .int()
         .positive()
         .default(60),

      // Session activity logging + anomaly detection (#1035)
      SESSION_ACTIVITY_LOGGING_ENABLED: booleanCoerce.default(true),
      SESSION_ACTIVITY_RETENTION_DAYS: z.coerce
         .number()
         .int()
         .positive()
         .default(30),
      SESSION_ACTIVITY_CLEANUP_ENABLED: booleanCoerce.default(true),
      SESSION_ACTIVITY_CLEANUP_INTERVAL_MINUTES: z.coerce
         .number()
         .int()
         .positive()
         .default(60),
      // Daily bounded retention worker. Keep dry-run enabled until an
      // operator explicitly opts into deleting production data.
      RETENTION_WORKER_ENABLED: booleanCoerce.default(true),
      RETENTION_DRY_RUN: booleanCoerce.default(true),
      // Partition maintenance (#1333)
      PARTITION_MANAGER_ENABLED: booleanCoerce.default(true),
      PARTITION_RETENTION_MONTHS: z.coerce
         .number()
         .int()
         .positive()
         .default(12),
      PARTITION_PRECREATE_MONTHS: z.coerce.number().int().positive().default(3),
      SESSION_ANOMALY_RATE_WINDOW_MINUTES: z.coerce
         .number()
         .int()
         .positive()
         .default(5),
      SESSION_ANOMALY_RATE_THRESHOLD: z.coerce
         .number()
         .int()
         .positive()
         .default(120),
      SESSION_ANOMALY_UNUSUAL_HOUR_START: z.coerce
         .number()
         .int()
         .min(0)
         .max(23)
         .default(1),
      SESSION_ANOMALY_UNUSUAL_HOUR_END: z.coerce
         .number()
         .int()
         .min(0)
         .max(23)
         .default(5),

      // Price movement detection job (feeds price_moved notifications)
      DETECT_PRICE_MOVEMENTS_ENABLED: booleanCoerce.default(true),
      DETECT_PRICE_MOVEMENTS_INTERVAL_MINUTES: z.coerce
         .number()
         .int()
         .positive()
         .default(5),

      // TWAP computation job (#963) — recomputes 1h/4h/24h TWAP per active key.
      TWAP_COMPUTATION_ENABLED: booleanCoerce.default(true),
      TWAP_COMPUTATION_INTERVAL_MINUTES: z.coerce
         .number()
         .int()
         .positive()
         .default(5),

      // Minimum number of observations a TWAPUpdated snapshot must carry for
      // GET /keys/:key_id/twap to treat it as valid (#1082). Below this the
      // endpoint responds with TWAPInvalid instead of a price.
      TWAP_MIN_OBSERVATIONS: z.coerce.number().int().positive().default(3),

      // Governance proposal sync job
      GOVERNANCE_SYNC_ENABLED: booleanCoerce.default(false),
      GOVERNANCE_SYNC_INTERVAL_MINUTES: z.coerce
         .number()
         .int()
         .positive()
         .default(5),

      // Key sunset watch (#931): number of consecutive inactive days before a
      // key is considered "near threshold" and surfaced by GET /keys/sunset-watch.
      // Keys whose on-chain KeySunsetFlagged event has been processed always
      // appear regardless of this threshold. Defaults to 30 days.
      KEY_SUNSET_INACTIVITY_THRESHOLD_DAYS: z.coerce
         .number()
         .int()
         .positive()
         .default(30),

      // Request body size limits (see docs/body-size-limits.md).
      // Accepts any size string understood by the `bytes` package used
      // internally by body-parser (e.g. '100kb', '1mb', '10mb').
      BODY_SIZE_LIMIT_DEFAULT: z.string().min(1).default('10mb'),
      BODY_SIZE_LIMIT_AUTH: optionalNonEmptyString,
      BODY_SIZE_LIMIT_ADMIN: optionalNonEmptyString,
      BODY_SIZE_LIMIT_CREATORS: optionalNonEmptyString,

      // Distributed tracing
      // Shared secret trusted internal callers present in the
      // `x-internal-service-token` header to have their incoming
      // `X-Trace-Id` header honored instead of a freshly generated one.
      // Left unset by default, so no caller is trusted unless configured.
      TRACE_ID_TRUSTED_TOKEN: optionalNonEmptyString,
      INTERNAL_SERVICE_KEY: optionalNonEmptyString,

      // Query cost governor (#755): rolling per-wallet (or per-IP, when
      // unauthenticated) database query budget. See
      // src/middlewares/query-cost-governor.middleware.ts.
      QUERY_COST_BUDGET: z.coerce.number().int().positive().default(200),
      QUERY_COST_WINDOW_MS: z.coerce.number().int().positive().default(60_000),
      // JSON object overriding/extending the default route->cost map in
      // src/constants/query-cost.constants.ts, e.g.
      // '{"GET /search": 8, "GET /custom-route": 2}'. Merged over the
      // defaults, not a full replacement, so operators only need to
      // specify what differs.
      QUERY_COST_MAP_JSON: optionalNonEmptyString,
      // Comma-separated wallet addresses that bypass the governor entirely.
      QUERY_COST_ADMIN_WALLETS: optionalNonEmptyString,
      // Comma-separated wallet addresses allowed to triage key reports via
      // the /admin/reports moderator queue (#1226).
      MODERATOR_WALLETS: optionalNonEmptyString,
      HORIZON_WEBHOOK_SECRET: optionalNonEmptyString,
      WEBHOOK_RETRY_BASE_DELAY_MS: z.coerce
         .number()
         .int()
         .positive()
         .default(1000),
      SSE_HEARTBEAT_INTERVAL_MS: z.coerce
         .number()
         .int()
         .positive()
         .default(15000),
      SSE_QUEUE_CAPACITY: z.coerce.number().int().positive().default(1000),
      SSE_QUEUE_FULL_TIMEOUT_MS: z.coerce
         .number()
         .int()
         .positive()
         .default(5000),
      SSE_REPLAY_MAX_EVENTS: z.coerce.number().int().positive().default(100),

      // SSE subscription management (src/modules/subscriptions) — a wallet's
      // subscription set, persisted in Redis, distinct from the per-connection
      // heartbeat/queue/replay tuning above.
      SSE_MAX_CONNECTIONS_PER_WALLET: z.coerce
         .number()
         .int()
         .positive()
         .default(10),
      SSE_SUBSCRIPTION_TTL_MS: z.coerce
         .number()
         .int()
         .positive()
         .default(300000),
      SSE_MAX_SUBSCRIPTIONS_PER_WALLET: z.coerce
         .number()
         .int()
         .positive()
         .default(10),
      SSE_THROTTLE_DURATION_MS: z.coerce
         .number()
         .int()
         .positive()
         .default(1000),

      // Oracle price feed staleness threshold and cache TTL.
      // ORACLE_STALENESS_THRESHOLD_MS: how old an oracle price can be before
      //   the response includes `isStale: true`. Default: 5 minutes.
      // ORACLE_CACHE_TTL_MS: how long the oracle-price response is cached in
      //   Redis. Should match the typical oracle update frequency. Default: 30 s.
      ORACLE_STALENESS_THRESHOLD_MS: z.coerce
         .number()
         .int()
         .positive()
         .default(300_000),
      ORACLE_CACHE_TTL_MS: z.coerce.number().int().positive().default(30_000),

      // Flash loan guard (#938): violations indexed from
      // FlashLoanGuardTriggered contract events. A wallet that reaches
      // FLASH_LOAN_VIOLATION_THRESHOLD uncleared violations is alerted and,
      // when FLASH_LOAN_AUTO_SUSPEND_ENABLED is true, suspended for
      // FLASH_LOAN_SUSPENSION_DURATION_HOURS (0 = indefinite, lifted once the
      // violation history ages out). Violations older than
      // FLASH_LOAN_VIOLATION_COOLDOWN_HOURS stop counting towards the
      // threshold and are cleared by the cleanup job.
      FLASH_LOAN_VIOLATION_THRESHOLD: z.coerce
         .number()
         .int()
         .positive()
         .default(3),
      FLASH_LOAN_AUTO_SUSPEND_ENABLED: booleanCoerce.default(true),
      FLASH_LOAN_VIOLATION_COOLDOWN_HOURS: z.coerce
         .number()
         .int()
         .positive()
         .default(24),
      FLASH_LOAN_SUSPENSION_DURATION_HOURS: z.coerce
         .number()
         .int()
         .nonnegative()
         .default(0),
      FLASH_LOAN_CLEANUP_ENABLED: booleanCoerce.default(true),
      FLASH_LOAN_CLEANUP_INTERVAL_MINUTES: z.coerce
         .number()
         .int()
         .positive()
         .default(60),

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

      // Campaign evaluation and expiry cron (#campaign-cron)
      CAMPAIGN_CRON_ENABLED: booleanCoerce.default(true),
      CAMPAIGN_EVALUATION_INTERVAL_HOURS: z.coerce
         .number()
         .int()
         .positive()
         .default(24),
      CAMPAIGN_END_CHECK_INTERVAL_MINUTES: z.coerce
         .number()
         .int()
         .positive()
         .default(60),
      CAMPAIGN_QUALIFICATION_BATCH_SIZE: z.coerce
         .number()
         .int()
         .positive()
         .default(100),
      CAMPAIGN_QUALIFICATION_CONCURRENCY: z.coerce
         .number()
         .int()
         .positive()
         .default(5),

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
      // Slow request threshold (#754): warn-level log for requests exceeding this duration
      SLOW_REQUEST_THRESHOLD_MS: z.coerce
         .number()
         .int()
         .positive()
         .default(2000),

      // PII scrubbing (src/lib/scrub.ts). Extra comma-separated field names
      // are redacted from logs and error reports in addition to the defaults.
      SCRUB_EXTRA_FIELDS: z.string().default(''),
      // Keys the wallet-address salt. Unset means a random per-process key,
      // so hashed wallets only correlate within one process lifetime.
      SCRUB_WALLET_HASH_SECRET: optionalNonEmptyString,
      // How often the wallet-address salt rotates.
      SCRUB_WALLET_SALT_ROTATION_DAYS: z.coerce.number().positive().default(7),
   })
   .passthrough()
   .catchall(z.any())
   .superRefine((data, ctx) => {
      if (data.HTTP_HEADERS_TIMEOUT_MS > data.HTTP_REQUEST_TIMEOUT_MS) {
         ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: ['HTTP_HEADERS_TIMEOUT_MS'],
            message:
               'HTTP_HEADERS_TIMEOUT_MS must not exceed HTTP_REQUEST_TIMEOUT_MS',
         });
      }

      if (data.MODE === 'production' && data.STELLAR_NETWORK === 'testnet') {
         ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: ['STELLAR_NETWORK'],
            message:
               'STELLAR_NETWORK should be "mainnet" when MODE is "production"',
         });
      }
   });
