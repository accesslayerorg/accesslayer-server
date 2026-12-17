import { z } from 'zod';
import { booleanCoerce, optionalNonEmptyString } from './helpers';

/**
 * Background jobs: indexer, cleanup workers, TWAP, governance sync,
 * campaigns, session anomalies, partitioning, and SSE / webhook infrastructure.
 */
export const jobsSchema = z.object({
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

   // Indexer feature flags
   ENABLE_INDEXER_DEDUPE: booleanCoerce.default(true),
   ENABLE_INDEXER_DLQ: booleanCoerce.default(true),
   ENABLE_INDEXER_CURSOR_STALENESS_WARNING: booleanCoerce.default(true),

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

   // Key sunset watch (#931): number of consecutive inactive days before a
   // key is considered "near threshold" and surfaced by GET /keys/sunset-watch.
   // Keys whose on-chain KeySunsetFlagged event has been processed always
   // appear regardless of this threshold. Defaults to 30 days.
   KEY_SUNSET_INACTIVITY_THRESHOLD_DAYS: z.coerce
      .number()
      .int()
      .positive()
      .default(30),

   // Webhook settings
   WEBHOOK_MAX_PER_CREATOR: z.coerce.number().int().positive().default(5),
   WEBHOOK_RETRY_MAX_ATTEMPTS: z.coerce.number().int().positive().default(3),
   WEBHOOK_RETRY_BASE_DELAY_MS: z.coerce
      .number()
      .int()
      .positive()
      .default(1000),
   HORIZON_WEBHOOK_SECRET: optionalNonEmptyString,

   // SSE transport tuning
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
   PARTITION_RETENTION_MONTHS: z.coerce.number().int().positive().default(12),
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
});
