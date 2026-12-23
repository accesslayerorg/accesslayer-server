/**
 * scripts/generate-env-docs.ts
 *
 * Generates docs/ENVIRONMENT_VARIABLES.md from the domain sub-schemas.
 *
 * Usage:
 *   pnpm ts-node --transpile-only src/scripts/generate-env-docs.ts
 *
 * The script reads the shape of each domain schema, formats a Markdown table
 * per domain, and writes the file. Each variable row shows:
 *   - Variable name
 *   - Inferred type (number | boolean | string | enum | URL | string (optional))
 *   - Required / No
 *   - Default value (from the schema's default, if any)
 *
 * To add a description to a variable, extend the DESCRIPTIONS map below.
 */

import * as fs from 'fs';
import * as path from 'path';
import { z } from 'zod';

// --- Domain schemas ---------------------------------------------------------

import { serverSchema } from '../config/server.schema';
import { authSchema } from '../config/auth.schema';
import { databaseSchema } from '../config/database.schema';
import { redisSchema } from '../config/redis.schema';
import { servicesSchema } from '../config/services.schema';
import { stellarSchema } from '../config/stellar.schema';
import { protocolSchema } from '../config/protocol.schema';
import { indexerSchema } from '../config/indexer.schema';
import { jobsSchema } from '../config/jobs.schema';
import { observabilitySchema } from '../config/observability.schema';

// ---------------------------------------------------------------------------
// Descriptions map — add one line per variable; keep alphabetical within
// each domain group for readability.
// ---------------------------------------------------------------------------

const DESCRIPTIONS: Record<string, string> = {
   // server
   PORT: 'HTTP server port.',
   MODE: 'Runtime mode: `development`, `production`, or `test`.',
   BACKEND_URL: 'Full URL where the backend is accessible.',
   FRONTEND_URL: 'Full URL of the frontend application (used for CORS).',
   PUBLIC_SITE_URL:
      'Public origin used for absolute URLs in `sitemap.xml` and `robots.txt`.',
   API_VERSION: 'API version string returned in response headers.',
   ENABLE_API_VERSION_HEADER: 'Include `X-API-Version` header in responses.',
   ENABLE_SCHEMA_VERSION_HEADER:
      'Include `X-Schema-Version` header in responses.',
   APP_SECRET: 'Secret key for signing operations (min 32 chars).',
   BODY_SIZE_LIMIT_DEFAULT:
      'Default request body size limit (e.g. `10mb`, `100kb`).',
   BODY_SIZE_LIMIT_AUTH: 'Body size limit override for auth routes.',
   BODY_SIZE_LIMIT_ADMIN: 'Body size limit override for admin routes.',
   BODY_SIZE_LIMIT_CREATORS: 'Body size limit override for creator routes.',
   SLOW_REQUEST_THRESHOLD_MS:
      'Log a warn when a request exceeds this duration (ms).',

   // auth
   NODE_ID: 'Logical node identifier included in structured logs.',
   GOOGLE_CLIENT_ID: 'Google OAuth client ID.',
   GOOGLE_CLIENT_SECRET: 'Google OAuth client secret.',
   JWT_SECRET: 'Secret key used to sign JWT tokens (min 32 chars).',
   JWT_ISSUER: 'JWT `iss` claim value.',
   JWT_AUDIENCE: 'JWT `aud` claim value required on every verified token.',
   JWT_EXPIRES_IN: 'JWT expiry string (e.g. `15m`, `1h`).',
   JWT_ACCESS_TOKEN_TTL_SECONDS: 'Access token lifetime in seconds.',
   VAPID_PUBLIC_KEY:
      'VAPID public key for Web Push. Push is disabled when unset.',
   VAPID_PRIVATE_KEY: 'VAPID private key for Web Push.',
   VAPID_SUBJECT: 'VAPID subject (mailto: or URL).',
   STELLAR_AUTH_SECRET:
      'SEP-10 challenge signing keypair secret. Falls back to ephemeral keypair when unset.',
   DOCS_ENABLED:
      'Expose Swagger UI at `/api/v1/docs` in production (`true`/`false`).',

   // database
   DATABASE_URL: 'PostgreSQL connection string.',
   DB_QUERY_TIMEOUT_MS: 'Database query timeout (ms).',
   DB_POOL_WAIT_WARN_MS:
      'Log a warning when waiting for a pool connection longer than this (ms).',
   DB_POOL_WAIT_ERROR_MS:
      'Treat pool wait as an error after this duration (ms).',

   // redis
   REDIS_URL: 'Redis connection URL.',
   ENABLE_REDIS_CACHE: 'Enable the Redis cache layer.',

   // services
   GMAIL_USER: 'Gmail account used for outbound email.',
   GMAIL_APP_PASSWORD: 'Gmail app-specific password.',
   CLOUDINARY_CLOUD_NAME: 'Cloudinary cloud name.',
   CLOUDINARY_API_KEY: 'Cloudinary API key.',
   CLOUDINARY_API_SECRET: 'Cloudinary API secret.',
   PAYSTACK_SECRET_KEY: 'Paystack secret key for payment processing.',
   PAYSTACK_PUBLIC_KEY: 'Paystack public key (optional).',
   PINATA_GATEWAY_URL: 'Base gateway used to resolve IPFS avatar CIDs.',

   // stellar
   STELLAR_NETWORK: 'Stellar network: `testnet` or `mainnet`.',
   STELLAR_HORIZON_URL: 'Stellar Horizon API endpoint.',
   STELLAR_SOROBAN_RPC_URL: 'Primary Soroban RPC endpoint.',
   SOROBAN_RPC_URLS:
      'Comma-separated Soroban RPC endpoints for health-based failover (#1336). Falls back to `STELLAR_SOROBAN_RPC_URL`.',
   RPC_POOL_PROBE_INTERVAL_MS:
      'How often the RPC pool probes each endpoint (ms).',
   RPC_POOL_COOLDOWN_MS: 'Time an unhealthy endpoint stays in cooldown (ms).',
   RPC_POOL_MAX_LEDGER_LAG:
      'Max ledger lag before an endpoint is considered unhealthy.',
   RPC_POOL_ERROR_RATE_THRESHOLD:
      'Error rate (0–1) above which an endpoint is ejected.',
   RPC_POOL_MIN_SAMPLES_FOR_ERROR_RATE:
      'Minimum samples before the error rate is evaluated.',
   RPC_POOL_HEDGE_DELAY_MS:
      'Delay before a hedged request is sent to a second endpoint (ms).',
   SOROBAN_SUBMIT_MAX_ATTEMPTS:
      'Max submission attempts for transient failures (#899).',
   SOROBAN_SUBMIT_BASE_DELAY_MS:
      'Exponential backoff base delay between submit retries (ms).',
   SOROBAN_SUBMIT_MAX_DELAY_MS: 'Cap for submit retry backoff (ms).',
   SOROBAN_POLL_INTERVAL_MS:
      'Delay between transaction confirmation polls (ms).',
   SOROBAN_POLL_TIMEOUT_MS: 'Total polling budget per confirmation (ms).',
   CIRCUIT_BREAKER_CONTRACT_ID:
      'Circuit breaker contract holding per-key `max_bps` config (#987).',
   CIRCUIT_BREAKER_CONFIG_CACHE_TTL_SECONDS:
      'TTL for cached circuit breaker contract reads (s).',
   DYNAMIC_FEE_CONTRACT_ID: 'Dynamic fee contract address (#1055).',
   CREATOR_KEYS_CONTRACT_ID:
      'Shared creator-keys contract (#1468). Used when a key has no registered contract of its own.',
   NONCE_REGISTRY_CONTRACT_ID:
      'On-chain single-use nonce registry contract (#1039).',
   NONCE_CACHE_TTL_SECONDS: 'TTL for cached nonces (s).',
   LP_CONTRACT_ID: 'LP position registry contract address.',
   STAKING_CONTRACT_ID: 'Staking contract for live reward simulation (#1086).',
   ISSUER_REPUTATION_CONTRACT_ID: 'Invoice issuer reputation contract.',
   INVOICE_TRANSFER_CONTRACT_ID: 'Invoice transfer contract.',
   INVOICE_MARKET_CONTRACT_ID: 'Invoice market contract.',
   INVOICE_MARKET_ABI: 'Invoice market ABI (JSON string).',
   INVOICE_FRAUD_CONTRACT_ID: 'Invoice fraud detection contract.',
   INVOICE_TIMELOCK_CONTRACT_ID: 'Invoice timelock contract.',
   PORTFOLIO_HEALTH_CONTRACT_ID:
      'Portfolio health score contract. Unset returns 503 from the health-score endpoint.',
   BADGE_CONTRACT_ID:
      'NFT badge minting contract (#1148). Both this and `BADGE_MINTER_SECRET` must be set.',
   BADGE_MINTER_SECRET:
      'Server keypair secret used to sign badge mint transactions.',
   VAULT_LENDING_CONTRACT_ID:
      'Lending vault contract. Both this and `LIQUIDATION_KEEPER_SECRET` must be set.',
   LIQUIDATION_KEEPER_SECRET:
      'Keypair secret used to submit liquidation transactions.',
   CIRCUIT_BREAKER_FAILURE_THRESHOLD:
      'Failures within the window before the circuit opens.',
   CIRCUIT_BREAKER_RATE_THRESHOLD:
      'Failure rate percentage (1–100) that opens the circuit.',
   CIRCUIT_BREAKER_COOLDOWN_SECONDS:
      'Seconds an open circuit waits before probing again.',
   CIRCUIT_BREAKER_WINDOW_SECONDS: 'Rolling window for failure counting (s).',
   CIRCUIT_BREAKER_SOROBAN_RPC_FAILURE_THRESHOLD:
      'Per-dependency Soroban RPC failure threshold override.',
   CIRCUIT_BREAKER_SOROBAN_RPC_RATE_THRESHOLD:
      'Per-dependency Soroban RPC failure rate override.',
   CIRCUIT_BREAKER_SOROBAN_RPC_COOLDOWN_SECONDS:
      'Per-dependency Soroban RPC cooldown override (s).',
   CIRCUIT_BREAKER_SOROBAN_RPC_WINDOW_SECONDS:
      'Per-dependency Soroban RPC rolling window override (s).',
   CIRCUIT_BREAKER_HORIZON_FAILURE_THRESHOLD:
      'Per-dependency Horizon failure threshold override.',
   CIRCUIT_BREAKER_HORIZON_RATE_THRESHOLD:
      'Per-dependency Horizon failure rate override.',
   CIRCUIT_BREAKER_HORIZON_COOLDOWN_SECONDS:
      'Per-dependency Horizon cooldown override (s).',
   CIRCUIT_BREAKER_HORIZON_WINDOW_SECONDS:
      'Per-dependency Horizon rolling window override (s).',
   CIRCUIT_BREAKER_REDIS_FAILURE_THRESHOLD:
      'Per-dependency Redis failure threshold override.',
   CIRCUIT_BREAKER_REDIS_RATE_THRESHOLD:
      'Per-dependency Redis failure rate override.',
   CIRCUIT_BREAKER_REDIS_COOLDOWN_SECONDS:
      'Per-dependency Redis cooldown override (s).',
   CIRCUIT_BREAKER_REDIS_WINDOW_SECONDS:
      'Per-dependency Redis rolling window override (s).',
   CIRCUIT_BREAKER_DATABASE_FAILURE_THRESHOLD:
      'Per-dependency database failure threshold override.',
   CIRCUIT_BREAKER_DATABASE_RATE_THRESHOLD:
      'Per-dependency database failure rate override.',
   CIRCUIT_BREAKER_DATABASE_COOLDOWN_SECONDS:
      'Per-dependency database cooldown override (s).',
   CIRCUIT_BREAKER_DATABASE_WINDOW_SECONDS:
      'Per-dependency database rolling window override (s).',

   // protocol
   LOCKUP_DURATION_SECONDS:
      'Seconds between a key buy and when it can be resold.',
   STAKING_LOCK_PERIOD_OPTIONS:
      'Comma-separated `name=seconds` lock period options for staking (#881).',
   REVENUE_DISTRIBUTION_CYCLE_DAYS:
      'Protocol revenue distribution cycle length in days (#883).',
   REFERRAL_REWARD_BPS:
      'Referral reward in basis points (500 = 5%), paid once per referee (#910).',
   REFERRAL_ABUSE_FUNDER_ALLOWLIST:
      'Comma-separated Stellar addresses of high-volume funders exempt from sybil checks (#1241).',
   ADMIN_MULTISIG_WALLETS:
      'Comma-separated Stellar addresses of the 2-of-3 admin quorum for key deprecation (#882).',
   KEY_SUNSET_INACTIVITY_THRESHOLD_DAYS:
      'Days of inactivity before a key appears in `GET /keys/sunset-watch` (#931).',
   ORDER_KEEPER_PROFIT_MARGIN_BPS:
      'Minimum keeper reward over simulated fees for limit orders, in basis points (#1279).',
   KEY_PRICE_VELOCITY_THRESHOLD_PCT:
      'Price move percentage that pauses a key after each indexed trade (#1195).',
   KEY_PRICE_VELOCITY_WINDOW_SIZE:
      'Number of trades used as the velocity comparison window (#1195).',
   GATE_CONFIG_CACHE_TTL_SECONDS:
      'TTL for cached key content gate config reads (s, #1150).',
   LP_FEE_BPS:
      'Basis points of trading volume allocated to LP reward pools (#1196).',
   LP_REWARD_ACCRUAL_ENABLED: 'Enable the hourly LP reward accrual job.',
   LP_REWARD_ACCRUAL_MAX_CATCHUP_EPOCHS:
      'Max missed epochs caught up per key per accrual run.',
   FLASH_LOAN_VIOLATION_THRESHOLD:
      'Uncleared `FlashLoanGuardTriggered` violations before alert/suspend (#938).',
   FLASH_LOAN_AUTO_SUSPEND_ENABLED:
      'Auto-suspend wallets that exceed the flash loan violation threshold.',
   FLASH_LOAN_VIOLATION_COOLDOWN_HOURS:
      'Hours before a violation stops counting toward the threshold.',
   FLASH_LOAN_SUSPENSION_DURATION_HOURS:
      'Auto-suspension length in hours; `0` suspends until history clears.',
   FLASH_LOAN_CLEANUP_ENABLED:
      'Enable the flash loan violation cooldown cleanup job.',
   FLASH_LOAN_CLEANUP_INTERVAL_MINUTES: 'Minutes between cleanup passes.',
   TOKEN_RESCUE_ALERT_THRESHOLD:
      'Base-unit amount above which a token rescue fires one alert (#1271).',
   PROTOCOL_ESCAPE_DELAY_LEDGERS:
      'Ledgers after a protocol pause before escape redemptions open (#1265).',
   BADGE_WHALE_THRESHOLD_XLM:
      'Single-swap XLM size that earns the WHALE_HOLDER badge.',
   BADGE_HOLD_MILESTONE_DAYS:
      'Continuous hold days that earn the DIAMOND_HANDS badge.',
   BADGE_TOP_TRADER_MAX_RANK:
      'Highest leaderboard rank (inclusive) that earns the TOP_TRADER badge.',
   BADGE_MINT_MAX_ATTEMPTS:
      'Max mint attempts before a transient failure is treated as terminal.',
   VAULT_HEALTH_MONITOR_ENABLED:
      'Enable the lending vault health monitor sweep.',
   VAULT_LIQUIDATION_KEEPER_ENABLED: 'Enable the liquidation keeper.',

   // indexer
   INDEXER_JITTER_FACTOR: 'Random jitter factor for retry backoff (0.0–1.0).',
   BACKGROUND_JOB_LOCK_TTL_MS: 'Time-to-live for distributed job locks (ms).',
   SLOW_QUERY_THRESHOLD_MS: 'Log queries slower than this threshold (ms).',
   CREATOR_LIST_SLOW_QUERY_THRESHOLD_MS:
      'Slow query threshold specifically for creator list queries (ms).',
   INDEXER_CURSOR_STALE_AGE_WARNING_MS:
      'Milliseconds before the indexer cursor is considered stale.',
   INDEXER_HEARTBEAT_STALE_THRESHOLD_MS:
      'Milliseconds before the indexer heartbeat is considered stale.',
   INDEXER_LEDGER_GAP_THRESHOLD_LEDGERS:
      'Ledgers behind the network head before a gap is reported (#1466).',
   METADATA_STALENESS_THRESHOLD_MS:
      'Age of a cached on-chain metadata read before re-fetching (ms, #986).',
   ENABLE_INDEXER_DEDUPE: 'Enable deduplication of indexer events.',
   ENABLE_INDEXER_DLQ:
      'Enable the dead-letter queue for failed indexer events.',
   ENABLE_INDEXER_CURSOR_STALENESS_WARNING:
      'Emit a warning log when the indexer cursor becomes stale.',
   LEADERBOARD_VOLUME_WINDOW_DAYS:
      'Rolling window used for leaderboard volume calculation (days).',
   LEADERBOARD_VOLUME_CACHE_TTL_SECONDS:
      'TTL for cached leaderboard volume results (s).',

   // jobs
   OWNERSHIP_SNAPSHOT_TABLE_NAME: 'Table name for creator ownership snapshots.',
   OWNERSHIP_SNAPSHOT_CLEANUP_DRY_RUN: 'Log deletes without executing them.',
   OWNERSHIP_SNAPSHOT_RETENTION_DAYS: 'Days to retain ownership snapshots.',
   OWNERSHIP_SNAPSHOT_CLEANUP_ENABLED:
      'Enable automatic ownership snapshot cleanup.',
   OWNERSHIP_SNAPSHOT_CLEANUP_INTERVAL_MINUTES: 'Minutes between cleanup runs.',
   PRICE_HISTORY_RETENTION_DAYS: 'Days to retain creator price history rows.',
   PRICE_HISTORY_CLEANUP_ENABLED:
      'Enable the price history cleanup job (#893).',
   PRICE_HISTORY_CLEANUP_INTERVAL_MINUTES:
      'Minutes between price history cleanup runs.',
   SESSION_ACTIVITY_LOGGING_ENABLED:
      'Enable session activity logging and anomaly detection (#1035).',
   SESSION_ACTIVITY_RETENTION_DAYS: 'Days to retain session activity records.',
   SESSION_ACTIVITY_CLEANUP_ENABLED: 'Enable the session activity cleanup job.',
   SESSION_ACTIVITY_CLEANUP_INTERVAL_MINUTES:
      'Minutes between session activity cleanup runs.',
   SESSION_ANOMALY_RATE_WINDOW_MINUTES:
      'Rolling window for anomaly rate counting (minutes).',
   SESSION_ANOMALY_RATE_THRESHOLD:
      'Requests within the window that trigger an anomaly alert.',
   SESSION_ANOMALY_UNUSUAL_HOUR_START:
      'Start of the unusual-hour window (UTC hour, 0–23).',
   SESSION_ANOMALY_UNUSUAL_HOUR_END:
      'End of the unusual-hour window (UTC hour, 0–23).',
   RETENTION_WORKER_ENABLED:
      'Schedule the daily data retention sweep at 03:00 UTC.',
   RETENTION_DRY_RUN:
      'Count eligible rows without deleting; set to `false` to prune.',
   PARTITION_MANAGER_ENABLED:
      'Enable the partition maintenance worker (#1333).',
   PARTITION_RETENTION_MONTHS:
      'Months of partitions to retain before dropping.',
   PARTITION_PRECREATE_MONTHS: 'Months of future partitions to pre-create.',
   DETECT_PRICE_MOVEMENTS_ENABLED: 'Enable the price movement detection job.',
   DETECT_PRICE_MOVEMENTS_INTERVAL_MINUTES:
      'Minutes between price movement detection runs.',
   TWAP_COMPUTATION_ENABLED: 'Enable the TWAP recomputation job (#963).',
   TWAP_COMPUTATION_INTERVAL_MINUTES:
      'Minutes between TWAP recomputation runs.',
   TWAP_MIN_OBSERVATIONS:
      'Minimum observations for a TWAP snapshot to be treated as valid (#1082).',
   GOVERNANCE_SYNC_ENABLED: 'Enable the governance proposal sync job.',
   GOVERNANCE_SYNC_INTERVAL_MINUTES: 'Minutes between governance sync runs.',
   CAMPAIGN_CRON_ENABLED: 'Enable campaign evaluation and expiry cron.',
   CAMPAIGN_EVALUATION_INTERVAL_HOURS:
      'Hours between campaign evaluation runs.',
   CAMPAIGN_END_CHECK_INTERVAL_MINUTES:
      'Minutes between campaign end-date checks.',
   CAMPAIGN_QUALIFICATION_BATCH_SIZE:
      'Wallets evaluated per campaign qualification batch.',
   CAMPAIGN_QUALIFICATION_CONCURRENCY:
      'Concurrent batches during campaign qualification.',

   // observability
   ENABLE_RESPONSE_TIMING: 'Include response timing in logs and headers.',
   ENABLE_REQUEST_LOGGING: 'Log incoming HTTP requests.',
   TRACE_ID_TRUSTED_TOKEN:
      'Shared secret. A caller presenting it in `x-internal-service-token` may supply its own `X-Trace-Id`.',
   INTERNAL_SERVICE_KEY:
      'Bearer token for the `/internal/health/circuits` endpoint.',
   SCRUB_EXTRA_FIELDS:
      'Comma-separated extra field names to redact from logs and error reports.',
   SCRUB_WALLET_HASH_SECRET:
      'Key for the rotating salt that hashes wallet addresses. Set in production so hashes correlate across restarts.',
   SCRUB_WALLET_SALT_ROTATION_DAYS:
      'How often the wallet-hash salt rotates (days).',
   QUERY_COST_BUDGET:
      'Per-wallet (or per-IP) database query budget within the window.',
   QUERY_COST_WINDOW_MS: 'Rolling window for the query cost governor (ms).',
   QUERY_COST_MAP_JSON:
      'JSON object overriding the default route→cost map, e.g. `{"GET /search": 8}`.',
   QUERY_COST_ADMIN_WALLETS:
      'Comma-separated wallet addresses that bypass the query cost governor.',
   MODERATOR_WALLETS:
      'Comma-separated wallet addresses allowed to triage key reports via `GET/PATCH /admin/reports`.',
   WEBHOOK_MAX_PER_CREATOR: 'Maximum active webhooks allowed per creator.',
   WEBHOOK_RETRY_MAX_ATTEMPTS:
      'Maximum delivery retry attempts for failed webhooks.',
   WEBHOOK_RETRY_BASE_DELAY_MS: 'Base delay between webhook retries (ms).',
   HORIZON_WEBHOOK_SECRET:
      'Shared secret for validating incoming Horizon webhook callbacks.',
   SSE_HEARTBEAT_INTERVAL_MS: 'Milliseconds between SSE heartbeat frames.',
   SSE_QUEUE_CAPACITY: 'Per-connection SSE event queue capacity.',
   SSE_QUEUE_FULL_TIMEOUT_MS:
      'Milliseconds to wait for a full queue to drain before dropping the event.',
   SSE_REPLAY_MAX_EVENTS: 'Maximum events replayed on SSE reconnect.',
   SSE_MAX_CONNECTIONS_PER_WALLET:
      'Maximum concurrent SSE connections per wallet.',
   SSE_SUBSCRIPTION_TTL_MS:
      'TTL for per-wallet subscription sets stored in Redis (ms).',
   SSE_MAX_SUBSCRIPTIONS_PER_WALLET: 'Maximum SSE subscriptions per wallet.',
   SSE_THROTTLE_DURATION_MS:
      'Minimum milliseconds between consecutive SSE events to the same client.',
   ORACLE_STALENESS_THRESHOLD_MS:
      'Age of an oracle price (ms) above which the response includes `isStale: true`.',
   ORACLE_CACHE_TTL_MS: 'TTL for cached oracle-price responses in Redis (ms).',
};

// ---------------------------------------------------------------------------
// Schema introspection helpers
// ---------------------------------------------------------------------------

type AnyZodDef = {
   typeName?: string;
   schema?: { _def: AnyZodDef };
   innerType?: { _def: AnyZodDef };
   values?: Record<string, string>;
   defaultValue?: () => unknown;
   checks?: Array<{ kind: string }>;
};

function unwrap(def: AnyZodDef): AnyZodDef {
   // Unwrap ZodEffects (preprocess / superRefine)
   if (def.typeName === 'ZodEffects' && def.schema)
      return unwrap(def.schema._def);
   // Unwrap ZodDefault
   if (def.typeName === 'ZodDefault' && def.innerType)
      return unwrap(def.innerType._def);
   // Unwrap ZodOptional
   if (def.typeName === 'ZodOptional' && def.innerType)
      return unwrap(def.innerType._def);
   return def;
}

function getDefault(def: AnyZodDef): string {
   if (def.typeName === 'ZodDefault') {
      const val = def.defaultValue?.();
      if (val === undefined || val === null) return '—';
      if (typeof val === 'string' && val.length > 40)
         return `\`${val.slice(0, 37)}…\``;
      return `\`${val}\``;
   }
   if (def.typeName === 'ZodEffects' && def.schema)
      return getDefault(def.schema._def);
   return '—';
}

function getType(def: AnyZodDef): string {
   const inner = unwrap(def);
   switch (inner.typeName) {
      case 'ZodNumber': {
         const checks = inner.checks ?? [];
         if (checks.some(c => c.kind === 'int')) return 'integer';
         return 'number';
      }
      case 'ZodBoolean':
         return 'boolean';
      case 'ZodEnum': {
         const vals = Object.values(inner.values ?? {}).map(v => `\`${v}\``);
         return vals.join(' \\| ');
      }
      case 'ZodString': {
         const checks = inner.checks ?? [];
         if (checks.some(c => c.kind === 'url')) return 'URL';
         return 'string';
      }
      default:
         return 'string';
   }
}

function isRequired(def: AnyZodDef): boolean {
   // Required if there's no default and not optional/nullable at the top level
   if (def.typeName === 'ZodDefault') return false;
   if (def.typeName === 'ZodOptional') return false;
   // ZodEffects wrapping an optional non-empty string helper
   if (def.typeName === 'ZodEffects') {
      // Check if the schema inside is optional
      const inner = def.schema;
      if (inner?._def?.typeName === 'ZodOptional') return false;
   }
   return true;
}

// ---------------------------------------------------------------------------
// Table builder
// ---------------------------------------------------------------------------

type ZodShape = Record<string, { _def: AnyZodDef }>;

function buildTable(schema: z.ZodTypeAny): string {
   // Unwrap ZodEffects layers, then read shape from _def.shape()
   let def = (schema as unknown as { _def: AnyZodDef })._def;
   while (def.typeName === 'ZodEffects' && def.schema) {
      def = def.schema._def;
   }
   const shapeFn = (def as unknown as { shape: () => ZodShape }).shape;
   const shape: ZodShape = shapeFn();

   const header = [
      '| Variable | Type | Required | Default | Description |',
      '| -------- | ---- | -------- | ------- | ----------- |',
   ];

   const rows = Object.entries(shape).map(([name, field]) => {
      const def = field._def;
      const type = getType(def);
      const req = isRequired(def) ? 'Yes' : 'No';
      const dflt = getDefault(def);
      const desc = DESCRIPTIONS[name] ?? '';
      return `| \`${name}\` | ${type} | ${req} | ${dflt} | ${desc} |`;
   });

   return [...header, ...rows].join('\n');
}

// ---------------------------------------------------------------------------
// Domain sections
// ---------------------------------------------------------------------------

const SECTIONS: Array<{ heading: string; schema: z.ZodTypeAny }> = [
   { heading: 'Server', schema: serverSchema },
   { heading: 'Auth', schema: authSchema },
   { heading: 'Database', schema: databaseSchema },
   { heading: 'Redis', schema: redisSchema },
   { heading: 'Third-Party Services', schema: servicesSchema },
   { heading: 'Stellar', schema: stellarSchema },
   { heading: 'Protocol', schema: protocolSchema },
   { heading: 'Indexer', schema: indexerSchema },
   { heading: 'Background Jobs', schema: jobsSchema },
   { heading: 'Observability', schema: observabilitySchema },
];

// ---------------------------------------------------------------------------
// Render
// ---------------------------------------------------------------------------

function render(): string {
   const tocEntries = SECTIONS.map(s => {
      const anchor = s.heading
         .toLowerCase()
         .replace(/[^a-z0-9]+/g, '-')
         .replace(/-$/, '');
      return `- [${s.heading}](#${anchor})`;
   });

   const body = SECTIONS.map(s => {
      return `## ${s.heading}\n\n${buildTable(s.schema)}`;
   }).join('\n\n---\n\n');

   return [
      '<!-- This file is auto-generated by src/scripts/generate-env-docs.ts -->',
      '<!-- Run: pnpm ts-node --transpile-only src/scripts/generate-env-docs.ts -->',
      '<!-- Do not edit manually; edit the DESCRIPTIONS map in the script instead. -->',
      '',
      '# Environment Variables Reference',
      '',
      'Complete reference for all server configuration environment variables.',
      'Variables are grouped by domain; each domain corresponds to a file in `src/config/`.',
      '',
      '## Contents',
      '',
      tocEntries.join('\n'),
      '',
      '---',
      '',
      body,
      '',
      '---',
      '',
      '## Type legend',
      '',
      '| Label | Meaning |',
      '| ----- | ------- |',
      '| `string` | UTF-8 text |',
      '| `integer` | Whole number (coerced from string) |',
      '| `number` | Decimal number (coerced from string) |',
      '| `boolean` | `true`, `false`, `1`, or `0` (coerced from string) |',
      '| `URL` | Valid HTTP/HTTPS URL |',
      '| enum values | One of the listed values |',
      '',
      '## Security notes',
      '',
      'Never commit `.env` to version control.',
      'Use `.env.example` as a template.',
      'Rotate `APP_SECRET`, `JWT_SECRET`, and third-party API keys regularly.',
      "In production, supply secrets via your platform's secrets manager rather than a file.",
      '',
   ].join('\n');
}

// ---------------------------------------------------------------------------
// Write
// ---------------------------------------------------------------------------

const outPath = path.resolve(
   __dirname,
   '..',
   '..',
   'docs',
   'ENVIRONMENT_VARIABLES.md'
);
fs.writeFileSync(outPath, render(), 'utf-8');
console.log(`Written: ${outPath}`);
