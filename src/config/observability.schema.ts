import { z } from 'zod';
import { booleanCoerce, optionalNonEmptyString } from './helpers';

/**
 * Logging, tracing, PII scrubbing, SSE tuning, oracle price feed, webhooks,
 * query cost governor, and moderation access lists.
 */
export const observabilitySchema = z.object({
   // HTTP request / response observability flags
   ENABLE_RESPONSE_TIMING: booleanCoerce.default(true),
   ENABLE_REQUEST_LOGGING: booleanCoerce.default(true),

   // Distributed tracing — shared secret trusted internal callers present in
   // `x-internal-service-token` to have their `X-Trace-Id` header honored
   // instead of a freshly generated one. Unset means no caller is trusted.
   TRACE_ID_TRUSTED_TOKEN: optionalNonEmptyString,
   INTERNAL_SERVICE_KEY: optionalNonEmptyString,

   // PII scrubbing (src/lib/scrub.ts).
   SCRUB_EXTRA_FIELDS: z.string().default(''),
   // Keys the wallet-address salt. Unset means a random per-process key,
   // so hashed wallets only correlate within one process lifetime.
   SCRUB_WALLET_HASH_SECRET: optionalNonEmptyString,
   // How often the wallet-address salt rotates.
   SCRUB_WALLET_SALT_ROTATION_DAYS: z.coerce.number().positive().default(7),

   // Query cost governor (#755): rolling per-wallet (or per-IP when
   // unauthenticated) database query budget.
   // See src/middlewares/query-cost-governor.middleware.ts.
   QUERY_COST_BUDGET: z.coerce.number().int().positive().default(200),
   QUERY_COST_WINDOW_MS: z.coerce.number().int().positive().default(60_000),
   // JSON object overriding/extending the default route→cost map in
   // src/constants/query-cost.constants.ts, e.g.
   // '{"GET /search": 8, "GET /custom-route": 2}'. Merged over defaults, so
   // operators only specify what differs.
   QUERY_COST_MAP_JSON: optionalNonEmptyString,
   // Comma-separated wallet addresses that bypass the governor entirely.
   QUERY_COST_ADMIN_WALLETS: optionalNonEmptyString,

   // Comma-separated wallet addresses allowed to triage key reports via the
   // /admin/reports moderator queue (#1226).
   MODERATOR_WALLETS: optionalNonEmptyString,

   // Webhook delivery settings
   WEBHOOK_MAX_PER_CREATOR: z.coerce.number().int().positive().default(5),
   WEBHOOK_RETRY_MAX_ATTEMPTS: z.coerce.number().int().positive().default(3),
   WEBHOOK_RETRY_BASE_DELAY_MS: z.coerce
      .number()
      .int()
      .positive()
      .default(1000),
   HORIZON_WEBHOOK_SECRET: optionalNonEmptyString,

   // SSE transport tuning — per-connection heartbeat, queue, and replay settings.
   SSE_HEARTBEAT_INTERVAL_MS: z.coerce.number().int().positive().default(15000),
   SSE_QUEUE_CAPACITY: z.coerce.number().int().positive().default(1000),
   SSE_QUEUE_FULL_TIMEOUT_MS: z.coerce.number().int().positive().default(5000),
   SSE_REPLAY_MAX_EVENTS: z.coerce.number().int().positive().default(100),

   // SSE subscription management (src/modules/subscriptions) — per-wallet
   // subscription sets persisted in Redis.
   SSE_MAX_CONNECTIONS_PER_WALLET: z.coerce
      .number()
      .int()
      .positive()
      .default(10),
   SSE_SUBSCRIPTION_TTL_MS: z.coerce.number().int().positive().default(300000),
   SSE_MAX_SUBSCRIPTIONS_PER_WALLET: z.coerce
      .number()
      .int()
      .positive()
      .default(10),
   SSE_THROTTLE_DURATION_MS: z.coerce.number().int().positive().default(1000),

   // Oracle price feed.
   // ORACLE_STALENESS_THRESHOLD_MS: how old an oracle price can be before
   //   the response includes `isStale: true`.
   // ORACLE_CACHE_TTL_MS: how long the oracle-price response is cached in
   //   Redis; should match the typical oracle update frequency.
   ORACLE_STALENESS_THRESHOLD_MS: z.coerce
      .number()
      .int()
      .positive()
      .default(300_000),
   ORACLE_CACHE_TTL_MS: z.coerce.number().int().positive().default(30_000),
});
