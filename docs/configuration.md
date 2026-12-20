# Configuration Guide

## Overview

The Access Layer server uses a layered configuration system with clear source
precedence. Configuration values are loaded from environment variables, with
schema validation and default values applied at startup.

## Configuration Source Precedence

Configuration values are resolved in the following order (highest to lowest
priority):

1. **System environment variables** — always win, even over `.env`.
2. **`.env` file** — loaded with `dotenv.config()`, which does not override variables already set in the process environment.
3. **Schema defaults** — defined in `src/config.schema.ts` with `.default()`.
4. **Validation failure** — startup fails if a required value is missing.

```
System environment → .env file → Schema default → Validation failure
```

**Example:**

```typescript
PORT: z.coerce.number().default(3000);
```

- If `PORT=4000` in `.env` or the system environment → uses `4000`
- If `PORT` is not set → uses default `3000`

```typescript
DATABASE_URL: z.string().min(1, 'DATABASE_URL is required');
```

- If `DATABASE_URL` is set → uses that value
- If `DATABASE_URL` is not set or empty → **startup fails** with an error message

### Override hierarchy example

```bash
# System environment
export PORT=5000

# .env file
PORT=4000

# Schema
PORT: z.coerce.number().default(3000)
```

**Result:** `PORT = 5000` (system environment wins).

### Configuration is immutable at runtime

Once loaded at startup, `envConfig` values do not change. To change
configuration, restart the server with new environment values.

## Configuration Loading Process

### 1. Environment File Loading

The server loads environment variables from `.env` at startup:

```typescript
import dotenv from 'dotenv';
dotenv.config();
```

- Reads `.env` in the project root if it exists.
- Does not override existing environment variables.
- Silent if `.env` is missing (uses system environment only).

### 2. Schema Validation

All configuration values are validated using Zod schemas in
[`src/config.schema.ts`](../src/config.schema.ts):

```typescript
export const envSchema = z.object({
   PORT: z.coerce.number().default(3000),
   MODE: z.enum(['development', 'production', 'test']).default('development'),
   DATABASE_URL: z.string().min(1, 'DATABASE_URL is required'),
   // ... more fields
});

export const envConfig = envSchema.parse(process.env);
```

Validation process:

1. Reads `process.env` (includes `.env` values).
2. Applies type coercion.
3. Validates against schema rules.
4. Applies default values for missing optional fields.
5. Fails startup if required fields are missing.

### 3. Runtime Access

```typescript
import { envConfig, appConfig } from './config';

const port = envConfig.PORT;
const origins = appConfig.allowedOrigins;
```

## Required Configuration

These values **must** be provided via environment variables. Startup fails if
any of them is missing or empty:

| Variable                | Type         | Description                              |
| ----------------------- | ------------ | ---------------------------------------- |
| `DATABASE_URL`          | string       | PostgreSQL connection string             |
| `GMAIL_USER`            | string       | Gmail account for email sending          |
| `GMAIL_APP_PASSWORD`    | string       | Gmail app-specific password              |
| `GOOGLE_CLIENT_ID`      | string       | Google OAuth client ID                   |
| `GOOGLE_CLIENT_SECRET`  | string       | Google OAuth client secret               |
| `BACKEND_URL`           | string (URL) | Backend server URL                       |
| `FRONTEND_URL`          | string (URL) | Frontend URL for CORS                    |
| `PUBLIC_SITE_URL`       | string (URL) | Public site origin for sitemap/robots    |
| `CLOUDINARY_CLOUD_NAME` | string       | Cloudinary cloud name                    |
| `CLOUDINARY_API_KEY`    | string       | Cloudinary API key                       |
| `CLOUDINARY_API_SECRET` | string       | Cloudinary API secret                    |
| `PAYSTACK_SECRET_KEY`   | string       | Paystack secret key for payment handling |

For local development, any non-empty placeholder satisfies startup validation.
See the [Local Development Setup Guide](./local-development-setup.md) for
example placeholder values.

## Environment Variables Reference

Complete reference for the server configuration environment variables.

### Application Core

| Variable          | Type         | Required | Default         | Description                                                                                                         |
| :---------------- | :----------- | :------- | :-------------- | :------------------------------------------------------------------------------------------------------------------ |
| `PORT`            | number       | No       | `3000`          | HTTP server port                                                                                                    |
| `MODE`            | enum         | No       | `development`   | Environment mode: `development`, `production`, or `test`                                                            |
| `BACKEND_URL`     | string (URL) | Yes      | -               | Full URL where the backend is accessible                                                                            |
| `FRONTEND_URL`    | string (URL) | Yes      | -               | Full URL of the frontend application for CORS                                                                       |
| `PUBLIC_SITE_URL` | string (URL) | Yes      | -               | Public origin of the website; used for absolute URLs in `sitemap.xml` and `robots.txt` (startup fails when missing) |
| `API_VERSION`     | string       | No       | `1.0.0`         | API version string returned in response headers                                                                     |
| `APP_SECRET`      | string       | No       | _(default key)_ | Secret key for signing operations (min 32 chars)                                                                    |

### Protocol

| Variable                               | Type    | Required | Default   | Description                                                                                                                                                                                                |
| :------------------------------------- | :------ | :------- | :-------- | :--------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `REVENUE_DISTRIBUTION_CYCLE_DAYS`      | number  | No       | `7`       | Length of each protocol revenue distribution cycle in days (#883)                                                                                                                                          |
| `REFERRAL_REWARD_BPS`                  | number  | No       | `500`     | Share of a referred wallet's first trade paid to the referrer, in basis points (500 = 5%). Paid once per referee (#910).                                                                                   |
| `REFERRAL_ABUSE_FUNDER_ALLOWLIST`      | string  | No       | _(unset)_ | Comma-separated Stellar addresses of known high-volume funders (exchange or anchor hot wallets). Wallets funded by these accounts skip the shared-funding and sybil-cluster referral abuse checks (#1241). |
| `ADMIN_MULTISIG_WALLETS`               | string  | No       | _(unset)_ | Comma-separated Stellar addresses of the 2-of-3 admin quorum for key deprecation (#882). When unset, two distinct valid signatures are still required but no allowlist is enforced (development default).  |
| `FLASH_LOAN_VIOLATION_THRESHOLD`       | number  | No       | `3`       | Uncleared `FlashLoanGuardTriggered` violations before a wallet is alerted and auto-suspended (#938)                                                                                                        |
| `FLASH_LOAN_AUTO_SUSPEND_ENABLED`      | boolean | No       | `true`    | Auto-suspend wallets that exceed the flash loan violation threshold (#938)                                                                                                                                 |
| `FLASH_LOAN_VIOLATION_COOLDOWN_HOURS`  | number  | No       | `24`      | How long a violation counts towards the threshold before the cooldown cleanup clears it (#938)                                                                                                             |
| `FLASH_LOAN_SUSPENSION_DURATION_HOURS` | number  | No       | `0`       | Auto-suspension length in hours; `0` suspends until the violation history clears (#938)                                                                                                                    |
| `FLASH_LOAN_CLEANUP_ENABLED`           | boolean | No       | `true`    | Enables the flash loan violation cooldown cleanup job (#938)                                                                                                                                               |
| `FLASH_LOAN_CLEANUP_INTERVAL_MINUTES`  | number  | No       | `60`      | Minutes between flash loan violation cooldown cleanup passes (#938)                                                                                                                                        |

### Database

| Variable              | Type   | Required | Default | Description                            |
| :-------------------- | :----- | :------- | :------ | :------------------------------------- |
| `DATABASE_URL`        | string | Yes      | -       | PostgreSQL connection string           |
| `DB_QUERY_TIMEOUT_MS` | number | No       | `5000`  | Database query timeout in milliseconds |

### Third-Party Services

#### Email (Gmail)

| Variable             | Type   | Required | Default | Description                      |
| :------------------- | :----- | :------- | :------ | :------------------------------- |
| `GMAIL_USER`         | string | Yes      | -       | Gmail account for sending emails |
| `GMAIL_APP_PASSWORD` | string | Yes      | -       | Gmail app-specific password      |

#### Google OAuth

| Variable               | Type   | Required | Default | Description                |
| :--------------------- | :----- | :------- | :------ | :------------------------- |
| `GOOGLE_CLIENT_ID`     | string | Yes      | -       | Google OAuth client ID     |
| `GOOGLE_CLIENT_SECRET` | string | Yes      | -       | Google OAuth client secret |

#### Cloudinary (Image Storage)

| Variable                | Type   | Required | Default | Description           |
| :---------------------- | :----- | :------- | :------ | :-------------------- |
| `CLOUDINARY_CLOUD_NAME` | string | Yes      | -       | Cloudinary cloud name |
| `CLOUDINARY_API_KEY`    | string | Yes      | -       | Cloudinary API key    |
| `CLOUDINARY_API_SECRET` | string | Yes      | -       | Cloudinary API secret |

#### Paystack (Payments)

| Variable              | Type   | Required | Default | Description                                |
| :-------------------- | :----- | :------- | :------ | :----------------------------------------- |
| `PAYSTACK_SECRET_KEY` | string | Yes      | -       | Paystack secret key for payment processing |
| `PAYSTACK_PUBLIC_KEY` | string | No       | -       | Paystack public key (optional)             |

#### Pinata (IPFS Gateway)

| Variable             | Type         | Required | Default                             | Description                                                                 |
| :------------------- | :----------- | :------- | :---------------------------------- | :-------------------------------------------------------------------------- |
| `PINATA_GATEWAY_URL` | string (URL) | No       | `https://gateway.pinata.cloud/ipfs` | Base gateway used to resolve IPFS avatar CIDs into public URLs for creators |

### Stellar Network

| Variable                       | Type         | Required | Default                               | Description                                                   |
| :----------------------------- | :----------- | :------- | :------------------------------------ | :------------------------------------------------------------ |
| `STELLAR_NETWORK`              | enum         | No       | `testnet`                             | Network to connect to: `testnet` or `mainnet`                 |
| `STELLAR_HORIZON_URL`          | string (URL) | No       | `https://horizon-testnet.stellar.org` | Stellar Horizon API endpoint                                  |
| `STELLAR_SOROBAN_RPC_URL`      | string (URL) | No       | `https://soroban-testnet.stellar.org` | Soroban RPC endpoint                                          |
| `SOROBAN_SUBMIT_MAX_ATTEMPTS`  | number       | No       | `3`                                   | Max submission attempts for transient failures (#899)         |
| `SOROBAN_SUBMIT_BASE_DELAY_MS` | number       | No       | `1000`                                | Exponential backoff base delay between submit attempts (#899) |
| `SOROBAN_SUBMIT_MAX_DELAY_MS`  | number       | No       | `15000`                               | Cap for submit retry backoff delays (#899)                    |
| `SOROBAN_POLL_INTERVAL_MS`     | number       | No       | `5000`                                | Delay between transaction confirmation polls (#899)           |
| `SOROBAN_POLL_TIMEOUT_MS`      | number       | No       | `120000`                              | Total polling budget per transaction confirmation (#899)      |

### Webhooks

| Variable                      | Type   | Required | Default | Description                                         |
| :---------------------------- | :----- | :------- | :------ | :-------------------------------------------------- |
| `WEBHOOK_MAX_PER_CREATOR`     | number | No       | `5`     | Maximum active webhooks allowed per creator         |
| `WEBHOOK_RETRY_MAX_ATTEMPTS`  | number | No       | `3`     | Maximum delivery retry attempts for failed webhooks |
| `WEBHOOK_RETRY_BASE_DELAY_MS` | number | No       | `1000`  | Base delay in milliseconds between webhook retries  |

### Indexer

#### Backfill

| Variable                    | Type   | Required | Default | Description                                                                                                                                   |
| :-------------------------- | :----- | :------- | :------ | :-------------------------------------------------------------------------------------------------------------------------------------------- |
| `BACKFILL_EVENT_SOURCE_URL` | string | No       | -       | Indexer worker export endpoint used by `scripts/backfill.ts` when `--source-url` is not passed. See [backfill runbook](./indexer/BACKFILL.md) |

#### Feature Flags

| Variable                                  | Type    | Required | Default | Description                                |
| :---------------------------------------- | :------ | :------- | :------ | :----------------------------------------- |
| `ENABLE_INDEXER_DEDUPE`                   | boolean | No       | `true`  | Enable deduplication of indexer events     |
| `ENABLE_INDEXER_DLQ`                      | boolean | No       | `true`  | Enable dead-letter queue for failed events |
| `ENABLE_INDEXER_CURSOR_STALENESS_WARNING` | boolean | No       | `true`  | Warn when indexer cursor becomes stale     |

#### Tuning

| Variable                               | Type         | Required | Default  | Description                                                      |
| :------------------------------------- | :----------- | :------- | :------- | :--------------------------------------------------------------- |
| `INDEXER_JITTER_FACTOR`                | number (0-1) | No       | `0.1`    | Random jitter factor for retry backoff (0.0 to 1.0)              |
| `INDEXER_CURSOR_STALE_AGE_WARNING_MS`  | number       | No       | `300000` | Milliseconds before cursor is considered stale (5 minutes)       |
| `INDEXER_HEARTBEAT_STALE_THRESHOLD_MS` | number       | No       | `300000` | Milliseconds before heartbeat is considered stale (5 minutes)    |
| `INDEXER_LEDGER_GAP_THRESHOLD_LEDGERS` | number       | No       | `50`     | Ledgers behind the network head before a gap is reported (#1466) |

### Performance & Observability

#### Logging

| Variable                          | Type    | Required | Default                | Description                                                                                                              |
| :-------------------------------- | :------ | :------- | :--------------------- | :----------------------------------------------------------------------------------------------------------------------- |
| `ENABLE_REQUEST_LOGGING`          | boolean | No       | `true`                 | Log incoming HTTP requests                                                                                               |
| `ENABLE_RESPONSE_TIMING`          | boolean | No       | `true`                 | Include response timing in logs and headers                                                                              |
| `ENABLE_API_VERSION_HEADER`       | boolean | No       | `true`                 | Include `X-API-Version` header in responses                                                                              |
| `ENABLE_SCHEMA_VERSION_HEADER`    | boolean | No       | `true`                 | Include `X-Schema-Version` header in responses                                                                           |
| `LOG_LEVEL`                       | string  | No       | `info`                 | Minimum Pino log level (`debug`, `info`, `warn`, `error`, `fatal`)                                                       |
| `SCRUB_EXTRA_FIELDS`              | string  | No       | -                      | Comma-separated extra field names redacted from logs and error reports (see [PII scrubbing](./logging-pii-scrubbing.md)) |
| `SCRUB_WALLET_HASH_SECRET`        | string  | No       | _(random per process)_ | Key for the rotating salt that hashes wallet addresses in logs. Set it in production so hashes correlate across restarts |
| `SCRUB_WALLET_SALT_ROTATION_DAYS` | number  | No       | `7`                    | How often the wallet-hash salt rotates; hashes do not correlate across rotations                                         |

Logs are emitted via [Pino](https://getpino.io/). In `development` mode they are pretty-printed
via `pino-pretty`; in `test` and `production` they are newline-delimited JSON with `time`,
`level`, and — whenever the log call happens within a request's call stack — `traceId`.

#### Distributed tracing

| Variable                 | Type   | Required | Default | Description                                                                                                                                                  |
| :----------------------- | :----- | :------- | :------ | :----------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `TRACE_ID_TRUSTED_TOKEN` | string | No       | (unset) | Shared secret. A caller presenting it in `x-internal-service-token` may supply its own `X-Trace-Id` header, which is reused instead of generating a new one. |

Every request is assigned a trace ID by `requestIdMiddleware`, stored in `AsyncLocalStorage`
(`src/utils/als.utils.ts`) for the lifetime of the request, and returned in both the
`X-Request-ID` and `X-Trace-Id` response headers. Because Pino's logger reads the trace ID out of
`AsyncLocalStorage` via a `mixin`, every log line emitted anywhere in that request's call
stack — middleware, service, or database layer — automatically carries the same `traceId`, with
no need to thread it through function arguments.

#### Query Performance

| Variable                               | Type   | Required | Default | Description                                                    |
| :------------------------------------- | :----- | :------- | :------ | :------------------------------------------------------------- |
| `SLOW_QUERY_THRESHOLD_MS`              | number | No       | `500`   | Log queries slower than this threshold (milliseconds)          |
| `CREATOR_LIST_SLOW_QUERY_THRESHOLD_MS` | number | No       | `500`   | Threshold specifically for creator list queries (milliseconds) |

### Background Jobs

#### Data Retention Worker

| Variable                   | Type    | Required | Default | Description                                                   |
| :------------------------- | :------ | :------- | :------ | :------------------------------------------------------------ |
| `RETENTION_WORKER_ENABLED` | boolean | No       | `true`  | Schedule retention sweeps daily at 03:00 UTC                  |
| `RETENTION_DRY_RUN`        | boolean | No       | `true`  | Count eligible rows without deleting; set to `false` to prune |

Retention rules and per-table age limits are defined in `src/config/retention.ts`.
The worker processes at most 1,000 rows per delete and pauses 50 ms between batches.
In-memory nonce guards are pruned after their 24-hour TTL; Redis cache and nonce
entries already expire via their configured TTLs. Deletion totals are exposed at
`GET /api/v1/metrics/retention` in Prometheus text format.

#### Ownership Snapshot Cleanup

| Variable                                      | Type    | Required | Default                       | Description                                         |
| :-------------------------------------------- | :------ | :------- | :---------------------------- | :-------------------------------------------------- |
| `OWNERSHIP_SNAPSHOT_CLEANUP_ENABLED`          | boolean | No       | `false`                       | Enable automatic cleanup of old ownership snapshots |
| `OWNERSHIP_SNAPSHOT_TABLE_NAME`               | string  | No       | `creator_ownership_snapshots` | Table name for ownership snapshots                  |
| `OWNERSHIP_SNAPSHOT_RETENTION_DAYS`           | number  | No       | `30`                          | Days to retain ownership snapshots before cleanup   |
| `OWNERSHIP_SNAPSHOT_CLEANUP_DRY_RUN`          | boolean | No       | `true`                        | Run cleanup in dry-run mode (log only, no deletion) |
| `OWNERSHIP_SNAPSHOT_CLEANUP_INTERVAL_MINUTES` | number  | No       | `60`                          | Interval in minutes between cleanup job runs        |

#### Job Coordination

| Variable                     | Type   | Required | Default  | Description                                        |
| :--------------------------- | :----- | :------- | :------- | :------------------------------------------------- |
| `BACKGROUND_JOB_LOCK_TTL_MS` | number | No       | `300000` | Time-to-live for distributed job locks (5 minutes) |

### Security Notes

#### Moderation

| Variable            | Type   | Required | Default | Description                                                                                                                               |
| :------------------ | :----- | :------- | :------ | :---------------------------------------------------------------------------------------------------------------------------------------- |
| `MODERATOR_WALLETS` | string | No       | -       | Comma-separated wallet addresses (case-insensitive) allowed to use `GET/PATCH /admin/reports`. When unset, every wallet gets `403` there. |

#### Credentials requiring regular rotation

- **`APP_SECRET`** — used for signing operations; rotate every 90 days.
- **`GMAIL_APP_PASSWORD`** — rotate if compromised or every 180 days.
- **`GOOGLE_CLIENT_SECRET`** — rotate if compromised.
- **`CLOUDINARY_API_SECRET`** — rotate if compromised.
- **`PAYSTACK_SECRET_KEY`** — rotate if compromised.
- **`STELLAR_SOROBAN_RPC_URL`** — may contain API keys in query params; treat as sensitive.

#### Type reference

- **string**: text value
- **number**: integer or decimal number
- **boolean**: `true`, `false`, `1`, or `0`
- **enum**: one of a specific set of allowed values
- **URL**: valid HTTP/HTTPS URL format

## Startup Configuration Summary

On boot, the server emits one structured log line summarizing the loaded
runtime configuration. This lets operators confirm how the process is
configured without inspecting the environment directly.

The summary is a **curated subset** of the configuration — the environment
context and the key feature flags — not a full environment dump. It is built by
`buildStartupConfigSummary` in [`src/utils/config-summary.utils.ts`](../src/utils/config-summary.utils.ts)
and logged by [`src/server.ts`](../src/server.ts):

```jsonc
{
   "level": 30,
   "msg": "Loaded runtime configuration summary",
   "environment": {
      "mode": "development",
      "port": 3000,
      "apiVersion": "1.0.0",
      "stellarNetwork": "testnet",
      "backendUrl": "http://localhost:3000",
      "frontendUrl": "http://localhost:5173",
   },
   "featureFlags": {
      "responseTiming": true,
      "apiVersionHeader": true,
      "schemaVersionHeader": true,
      "requestLogging": true,
      "indexerDedupe": true,
      "indexerDlq": true,
      "indexerCursorStalenessWarning": true,
      "ownershipSnapshotCleanup": false,
   },
}
```

**No secrets are logged.** Values flow through `maskSensitiveConfigValues`
([`src/utils/config-mask.utils.ts`](../src/utils/config-mask.utils.ts)), and
only non-sensitive keys are selected. Secrets, passwords, API keys, tokens, and
the `DATABASE_URL` credentials are never included.

**Validate locally:** start the server (`pnpm dev`) and look for the
`Loaded runtime configuration summary` line. To add a field to the summary,
extend `buildStartupConfigSummary` and its test
(`src/utils/config-summary.utils.test.ts`).

## Configuration by Environment

### Development

Recommended `.env` values:

```bash
MODE=development
PORT=3000
DATABASE_URL=postgresql://postgres:postgres@localhost:5432/accesslayer
BACKEND_URL=http://localhost:3000
FRONTEND_URL=http://localhost:5173
APP_SECRET=your_32_character_long_secret_string_here
```

Behavior:

- Verbose logging (includes query logs)
- Detailed error messages with stack traces
- Higher rate limits
- Development-specific CORS origins

### Production

Required environment variables:

```bash
MODE=production
PORT=3000
DATABASE_URL=postgresql://user:pass@host:5432/db
BACKEND_URL=https://api.yourdomain.com
FRONTEND_URL=https://yourdomain.com
APP_SECRET=<secure-random-32-char-string>
# ... all other required variables
```

Behavior:

- Minimal logging (errors only)
- Generic error messages (no stack traces)
- Stricter rate limits
- Production CORS origins only

### Test

Recommended `.env.test` values:

```bash
MODE=test
DATABASE_URL=postgresql://postgres:postgres@localhost:5432/accesslayer_test
# ... minimal required values for tests
```

Behavior:

- Test-specific database
- Minimal logging
- Fast timeouts
- Rate limiting skipped when `MODE=test`, `NODE_ENV=test`, or `DISABLE_RATE_LIMIT=true`

## Type Coercion

The configuration system coerces string values to the expected types.

### Number Coercion

```typescript
PORT: z.coerce.number().default(3000);
```

- `PORT=4000` → `4000` (number)
- `PORT="4000"` → `4000` (number)
- `PORT=invalid` → validation error

### Boolean Coercion

Boolean variables use a helper in `src/config.schema.ts` that accepts only
recognized values:

```typescript
const booleanCoerce = z.preprocess(val => {
   if (typeof val === 'string') {
      const lower = val.toLowerCase();
      if (lower === 'true' || lower === '1') return true;
      if (lower === 'false' || lower === '0') return false;
   }
   return val;
}, z.coerce.boolean());
```

Examples:

- `ENABLE_RESPONSE_TIMING=true` → `true`
- `ENABLE_RESPONSE_TIMING=false` → `false`
- `ENABLE_RESPONSE_TIMING=1` → `true`
- `ENABLE_RESPONSE_TIMING=0` → `false`

### Enum Validation

```typescript
MODE: z.enum(['development', 'production', 'test']).default('development');
```

- `MODE=production` → `"production"`
- `MODE=invalid` → validation error

## Validation Rules

### String Validation

```typescript
DATABASE_URL: z.string().min(1, 'DATABASE_URL is required');
```

- Must be a non-empty string.
- Fails with a custom error message if missing.

### URL Validation

```typescript
FRONTEND_URL: z.string().url('FRONTEND_URL must be a valid URL');
```

- Must be a valid URL with protocol (`http://` or `https://`).

### Number Range Validation

```typescript
INDEXER_JITTER_FACTOR: z.coerce.number().min(0).max(1).default(0.1);
```

- Must be between 0 and 1.

### Positive Integer Validation

```typescript
BACKGROUND_JOB_LOCK_TTL_MS: z.coerce.number().int().positive().default(300000);
```

- Must be a positive integer with no decimals.

## Configuration Access Patterns

### Direct Access

```typescript
import { envConfig } from './config';

const port = envConfig.PORT;
const mode = envConfig.MODE;
```

### Conditional Logic

```typescript
if (envConfig.MODE === 'development') {
   // Development-specific behavior
}

if (envConfig.ENABLE_REQUEST_LOGGING) {
   // Enable logging middleware
}
```

### Default Parameters

```typescript
function warnIfStale(
   lastUpdated: Date,
   thresholdMs: number = envConfig.INDEXER_CURSOR_STALE_AGE_WARNING_MS
) {
   // Use config value as default
}
```

## Troubleshooting

### Startup Fails with "Required" Error

**Error:**

```
MissingRequiredEnvError: Missing required environment variables: ...
```

**Solution:**

1. Check the `.env` file exists in the project root.
2. Verify the variable is defined and non-empty.
3. Check for typos in the variable name.
4. Restart the server after changing `.env`.

### Type Validation Errors

**Error:**

```
ZodError: Expected number, received string
```

**Solution:**

1. Check the value format matches the expected type.
2. For numbers, use digits only (e.g., `PORT=3000`).
3. For booleans, use `true`/`false` or `1`/`0`.
4. For enums, use exact allowed values.

### URL Validation Errors

**Error:**

```
ZodError: FRONTEND_URL must be a valid URL
```

**Solution:** Include the protocol (`https://example.com`, not `example.com`);
check for typos and trailing spaces.

### Environment Variables Not Loading

**Symptoms:** defaults are used instead of `.env` values; changes to `.env`
have no effect.

**Solution:**

1. Verify `.env` is in the project root (not `src/`).
2. Restart the server after changing `.env`.
3. Check the file is named exactly `.env` (not `.env.txt`).
4. Verify there are no syntax errors in `.env`.

## Security Best Practices

### Secrets Management

- **Development:** use a gitignored `.env` file; never commit `.env`; use `.env.example` as the template.
- **Production:** use environment variables from the hosting platform or a secrets manager; rotate secrets regularly.

### APP_SECRET

- Minimum 32 characters.
- Use a cryptographically random string, unique per environment.

Generate a secure secret:

```bash
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

### Database Credentials

- Use strong passwords and least-privilege database users.
- Use SSL/TLS for connections.
- Rotate credentials regularly.

## Configuration File Reference

| File                   | Purpose                     | Version Control |
| :--------------------- | :-------------------------- | :-------------- |
| `.env`                 | Local environment variables | Not committed   |
| `.env.example`         | Template with defaults      | Committed       |
| `src/config.schema.ts` | Schema and validation       | Committed       |

Configuration flow:

```
.env file
    ↓
process.env (merged with system env; system env wins)
    ↓
dotenv.config() (loads .env without overriding existing values)
    ↓
envSchema.parse(process.env) (validates)
    ↓
envConfig (typed, validated, immutable config)
    ↓
Application code
```

## Adding New Configuration

1. **Add to schema:** edit `src/config.schema.ts` and add the field with a default or validation rule.
2. **Add to `.env.example`:** document the variable with a safe example value.
3. **Document in this file:** add it to the matching table under [Environment Variables Reference](#environment-variables-reference).
4. **Use in code:**

   ```typescript
   import { envConfig } from './config';

   const value = envConfig.NEW_CONFIG_VALUE;
   ```

## Related Documentation

- [Local Development Setup](./local-development-setup.md) — fresh-clone setup and verification
- [API Versioning](./api-versioning.md) — API version configuration
- [Query Debug](./query-normalization-debug.md) — debug logging configuration
- [Rate Limiting](./rate-limiting.md) — rate limiting configuration and thresholds
- [Logging and PII scrubbing](./logging-pii-scrubbing.md) — log field redaction
- [.env.example](../.env.example) — template with all variables
