# Environment Variables Reference

Complete reference for all server configuration environment variables.

## Categories

- [Application Core](#application-core)
- [Protocol](#protocol)
- [Database](#database)
- [Third-Party Services](#third-party-services)
- [Stellar Network](#stellar-network)
- [Webhooks](#webhooks)
- [Indexer](#indexer)
- [Performance & Observability](#performance--observability)
- [Background Jobs](#background-jobs)
- [Security Notes](#security-notes)

---

## Application Core

| Variable          | Type         | Required | Default         | Description                                                                                                         |
| ----------------- | ------------ | -------- | --------------- | ------------------------------------------------------------------------------------------------------------------- |
| `PORT`            | number       | No       | `3000`          | HTTP server port                                                                                                    |
| `MODE`            | enum         | No       | `development`   | Environment mode: `development`, `production`, or `test`                                                            |
| `BACKEND_URL`     | string (URL) | Yes      | -               | Full URL where the backend is accessible                                                                            |
| `FRONTEND_URL`    | string (URL) | Yes      | -               | Full URL of the frontend application for CORS                                                                       |
| `PUBLIC_SITE_URL` | string (URL) | Yes      | -               | Public origin of the website; used for absolute URLs in `sitemap.xml` and `robots.txt` (startup fails when missing) |
| `API_VERSION`     | string       | No       | `1.0.0`         | API version string returned in response headers                                                                     |
| `APP_SECRET`      | string       | No       | _(default key)_ | Secret key for signing operations (min 32 chars)                                                                    |

---

## Protocol

| Variable                               | Type    | Required | Default   | Description                                                                                                                                                                                                |
| -------------------------------------- | ------- | -------- | --------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `REVENUE_DISTRIBUTION_CYCLE_DAYS`      | number  | No       | `7`       | Length of each protocol revenue distribution cycle in days (#883)                                                                                                                                          |
| `REFERRAL_REWARD_BPS`                  | number  | No       | `500`     | Share of a referred wallet's first trade paid to the referrer, in basis points (500 = 5%). Paid once per referee (#910).                                                                                   |
| `REFERRAL_ABUSE_FUNDER_ALLOWLIST`      | string  | No       | _(unset)_ | Comma-separated Stellar addresses of known high-volume funders (exchange or anchor hot wallets). Wallets funded by these accounts skip the shared-funding and sybil-cluster referral abuse checks (#1241). |
| `ADMIN_MULTISIG_WALLETS`               | string  | No       | _(unset)_ | Comma-separated Stellar addresses of the 2-of-3 admin quorum for key deprecation (#882). When unset, two distinct valid signatures are still required but no allowlist is enforced (development default).  |
| Variable                               | Type    | Required | Default   | Description                                                                                                                                                                                                |
| -------------------------------------- | ------- | -------- | --------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------  |
| `REVENUE_DISTRIBUTION_CYCLE_DAYS`      | number  | No       | `7`       | Length of each protocol revenue distribution cycle in days (#883)                                                                                                                                          |
| `ADMIN_MULTISIG_WALLETS`               | string  | No       | _(unset)_ | Comma-separated Stellar addresses of the 2-of-3 admin quorum for key deprecation (#882). When unset, two distinct valid signatures are still required but no allowlist is enforced (development default).  |
| `FLASH_LOAN_VIOLATION_THRESHOLD`       | number  | No       | `3`       | Uncleared `FlashLoanGuardTriggered` violations before a wallet is alerted and auto-suspended (#938)                                                                                                        |
| `FLASH_LOAN_AUTO_SUSPEND_ENABLED`      | boolean | No       | `true`    | Auto-suspend wallets that exceed the flash loan violation threshold (#938)                                                                                                                                 |
| `FLASH_LOAN_VIOLATION_COOLDOWN_HOURS`  | number  | No       | `24`      | How long a violation counts towards the threshold before the cooldown cleanup clears it (#938)                                                                                                             |
| `FLASH_LOAN_SUSPENSION_DURATION_HOURS` | number  | No       | `0`       | Auto-suspension length in hours; `0` suspends until the violation history clears (#938)                                                                                                                    |
| `FLASH_LOAN_CLEANUP_ENABLED`           | boolean | No       | `true`    | Enables the flash loan violation cooldown cleanup job (#938)                                                                                                                                               |
| `FLASH_LOAN_CLEANUP_INTERVAL_MINUTES`  | number  | No       | `60`      | Minutes between flash loan violation cooldown cleanup passes (#938)                                                                                                                                        |

---

## Database

| Variable              | Type   | Required | Default | Description                            |
| --------------------- | ------ | -------- | ------- | -------------------------------------- |
| `DATABASE_URL`        | string | Yes      | -       | PostgreSQL connection string           |
| `DB_QUERY_TIMEOUT_MS` | number | No       | `5000`  | Database query timeout in milliseconds |

---

## Third-Party Services

### Email (Gmail)

| Variable             | Type   | Required | Default | Description                      |
| -------------------- | ------ | -------- | ------- | -------------------------------- |
| `GMAIL_USER`         | string | Yes      | -       | Gmail account for sending emails |
| `GMAIL_APP_PASSWORD` | string | Yes      | -       | Gmail app-specific password      |

### Google OAuth

| Variable               | Type   | Required | Default | Description                |
| ---------------------- | ------ | -------- | ------- | -------------------------- |
| `GOOGLE_CLIENT_ID`     | string | Yes      | -       | Google OAuth client ID     |
| `GOOGLE_CLIENT_SECRET` | string | Yes      | -       | Google OAuth client secret |

### Cloudinary (Image Storage)

| Variable                | Type   | Required | Default | Description           |
| ----------------------- | ------ | -------- | ------- | --------------------- |
| `CLOUDINARY_CLOUD_NAME` | string | Yes      | -       | Cloudinary cloud name |
| `CLOUDINARY_API_KEY`    | string | Yes      | -       | Cloudinary API key    |
| `CLOUDINARY_API_SECRET` | string | Yes      | -       | Cloudinary API secret |

### Paystack (Payments)

| Variable              | Type   | Required | Default | Description                                |
| --------------------- | ------ | -------- | ------- | ------------------------------------------ |
| `PAYSTACK_SECRET_KEY` | string | Yes      | -       | Paystack secret key for payment processing |
| `PAYSTACK_PUBLIC_KEY` | string | No       | -       | Paystack public key (optional)             |

### Pinata (IPFS Gateway)

| Variable             | Type         | Required | Default                             | Description                                                                 |
| -------------------- | ------------ | -------- | ----------------------------------- | --------------------------------------------------------------------------- |
| `PINATA_GATEWAY_URL` | string (URL) | No       | `https://gateway.pinata.cloud/ipfs` | Base gateway used to resolve IPFS avatar CIDs into public URLs for creators |

---

## Stellar Network

| Variable                       | Type         | Required | Default                               | Description                                                   |
| ------------------------------ | ------------ | -------- | ------------------------------------- | ------------------------------------------------------------- |
| `STELLAR_NETWORK`              | enum         | No       | `testnet`                             | Network to connect to: `testnet` or `mainnet`                 |
| `STELLAR_HORIZON_URL`          | string (URL) | No       | `https://horizon-testnet.stellar.org` | Stellar Horizon API endpoint                                  |
| `STELLAR_SOROBAN_RPC_URL`      | string (URL) | No       | `https://soroban-testnet.stellar.org` | Soroban RPC endpoint                                          |
| `SOROBAN_SUBMIT_MAX_ATTEMPTS`  | number       | No       | `3`                                   | Max submission attempts for transient failures (#899)         |
| `SOROBAN_SUBMIT_BASE_DELAY_MS` | number       | No       | `1000`                                | Exponential backoff base delay between submit attempts (#899) |
| `SOROBAN_SUBMIT_MAX_DELAY_MS`  | number       | No       | `15000`                               | Cap for submit retry backoff delays (#899)                    |
| `SOROBAN_POLL_INTERVAL_MS`     | number       | No       | `5000`                                | Delay between transaction confirmation polls (#899)           |
| `SOROBAN_POLL_TIMEOUT_MS`      | number       | No       | `120000`                              | Total polling budget per transaction confirmation (#899)      |

---

## Webhooks

| Variable                      | Type   | Required | Default | Description                                         |
| ----------------------------- | ------ | -------- | ------- | --------------------------------------------------- |
| `WEBHOOK_MAX_PER_CREATOR`     | number | No       | `5`     | Maximum active webhooks allowed per creator         |
| `WEBHOOK_RETRY_MAX_ATTEMPTS`  | number | No       | `3`     | Maximum delivery retry attempts for failed webhooks |
| `WEBHOOK_RETRY_BASE_DELAY_MS` | number | No       | `1000`  | Base delay in milliseconds between webhook retries  |

---

## Indexer

### Backfill

| Variable                    | Type   | Required | Default | Description                                                                                                                                   |
| --------------------------- | ------ | -------- | ------- | --------------------------------------------------------------------------------------------------------------------------------------------- |
| `BACKFILL_EVENT_SOURCE_URL` | string | No       | -       | Indexer worker export endpoint used by `scripts/backfill.ts` when `--source-url` is not passed. See [backfill runbook](./indexer/BACKFILL.md) |

### Feature Flags

| Variable                                  | Type    | Required | Default | Description                                |
| ----------------------------------------- | ------- | -------- | ------- | ------------------------------------------ |
| `ENABLE_INDEXER_DEDUPE`                   | boolean | No       | `true`  | Enable deduplication of indexer events     |
| `ENABLE_INDEXER_DLQ`                      | boolean | No       | `true`  | Enable dead-letter queue for failed events |
| `ENABLE_INDEXER_CURSOR_STALENESS_WARNING` | boolean | No       | `true`  | Warn when indexer cursor becomes stale     |

### Tuning

| Variable                               | Type         | Required | Default  | Description                                                      |
| -------------------------------------- | ------------ | -------- | -------- | ---------------------------------------------------------------- |
| `INDEXER_JITTER_FACTOR`                | number (0-1) | No       | `0.1`    | Random jitter factor for retry backoff (0.0 to 1.0)              |
| `INDEXER_CURSOR_STALE_AGE_WARNING_MS`  | number       | No       | `300000` | Milliseconds before cursor is considered stale (5 minutes)       |
| `INDEXER_HEARTBEAT_STALE_THRESHOLD_MS` | number       | No       | `300000` | Milliseconds before heartbeat is considered stale (5 minutes)    |
| `INDEXER_LEDGER_GAP_THRESHOLD_LEDGERS` | number       | No       | `50`     | Ledgers behind the network head before a gap is reported (#1466) |

---

## Performance & Observability

### Inbound HTTP Server

| Variable                     | Type   | Required | Default  | Description                                                                                             |
| ---------------------------- | ------ | -------- | -------- | ------------------------------------------------------------------------------------------------------- |
| `HTTP_REQUEST_TIMEOUT_MS`    | number | No       | `120000` | Maximum time to receive a complete request, including its body; slow requests receive HTTP 408.         |
| `HTTP_HEADERS_TIMEOUT_MS`    | number | No       | `60000`  | Maximum time to receive complete HTTP headers; must not exceed `HTTP_REQUEST_TIMEOUT_MS`.               |
| `HTTP_KEEP_ALIVE_TIMEOUT_MS` | number | No       | `65000`  | Idle keep-alive time after a response; default exceeds the common 60-second load-balancer idle timeout. |

These settings apply while the server receives requests and while a connection is idle
between requests. They do not impose a response-duration limit, so active SSE streams are
not cut off by these timeouts. If a load balancer uses an idle timeout longer than 65 seconds,
set `HTTP_KEEP_ALIVE_TIMEOUT_MS` higher than that value.

### Logging

| Variable                          | Type    | Required | Default                | Description                                                                                                              |
| --------------------------------- | ------- | -------- | ---------------------- | ------------------------------------------------------------------------------------------------------------------------ |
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
| ------------------------ | ------ | -------- | ------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `TRACE_ID_TRUSTED_TOKEN` | string | No       | (unset) | Shared secret. A caller presenting it in `x-internal-service-token` may supply its own `X-Trace-Id` header, which is reused instead of generating a new one. |

Every request is assigned a trace ID by `requestIdMiddleware`, stored in `AsyncLocalStorage`
(`src/utils/als.utils.ts`) for the lifetime of the request, and returned in both the
`X-Request-ID` and `X-Trace-Id` response headers. Because Pino's logger reads the trace ID out of
`AsyncLocalStorage` via a `mixin`, every log line emitted anywhere in that request's call
stack — middleware, service, or database layer — automatically carries the same `traceId`, with
no need to thread it through function arguments.

### Query Performance

| Variable                               | Type   | Required | Default | Description                                                    |
| -------------------------------------- | ------ | -------- | ------- | -------------------------------------------------------------- |
| `SLOW_QUERY_THRESHOLD_MS`              | number | No       | `500`   | Log queries slower than this threshold (milliseconds)          |
| `CREATOR_LIST_SLOW_QUERY_THRESHOLD_MS` | number | No       | `500`   | Threshold specifically for creator list queries (milliseconds) |

---

## Background Jobs

### Data Retention Worker

| Variable                   | Type    | Required | Default | Description                                                   |
| -------------------------- | ------- | -------- | ------- | ------------------------------------------------------------- |
| `RETENTION_WORKER_ENABLED` | boolean | No       | `true`  | Schedule retention sweeps daily at 03:00 UTC                  |
| `RETENTION_DRY_RUN`        | boolean | No       | `true`  | Count eligible rows without deleting; set to `false` to prune |

Retention rules and per-table age limits are defined in `src/config/retention.ts`.
The worker processes at most 1,000 rows per delete and pauses 50 ms between batches.
In-memory nonce guards are pruned after their 24-hour TTL; Redis cache and nonce
entries already expire via their configured TTLs. Deletion totals are exposed at
`GET /api/v1/metrics/retention` in Prometheus text format.

### Ownership Snapshot Cleanup

| Variable                                      | Type    | Required | Default                       | Description                                         |
| --------------------------------------------- | ------- | -------- | ----------------------------- | --------------------------------------------------- |
| `OWNERSHIP_SNAPSHOT_CLEANUP_ENABLED`          | boolean | No       | `false`                       | Enable automatic cleanup of old ownership snapshots |
| `OWNERSHIP_SNAPSHOT_TABLE_NAME`               | string  | No       | `creator_ownership_snapshots` | Table name for ownership snapshots                  |
| `OWNERSHIP_SNAPSHOT_RETENTION_DAYS`           | number  | No       | `30`                          | Days to retain ownership snapshots before cleanup   |
| `OWNERSHIP_SNAPSHOT_CLEANUP_DRY_RUN`          | boolean | No       | `true`                        | Run cleanup in dry-run mode (log only, no deletion) |
| `OWNERSHIP_SNAPSHOT_CLEANUP_INTERVAL_MINUTES` | number  | No       | `60`                          | Interval in minutes between cleanup job runs        |

### Job Coordination

| Variable                     | Type   | Required | Default  | Description                                        |
| ---------------------------- | ------ | -------- | -------- | -------------------------------------------------- |
| `BACKGROUND_JOB_LOCK_TTL_MS` | number | No       | `300000` | Time-to-live for distributed job locks (5 minutes) |

---

## Security Notes

### Moderation

| Variable            | Type   | Required | Default | Description                                                                                                                               |
| ------------------- | ------ | -------- | ------- | ----------------------------------------------------------------------------------------------------------------------------------------- |
| `MODERATOR_WALLETS` | string | No       | -       | Comma-separated wallet addresses (case-insensitive) allowed to use `GET/PATCH /admin/reports`. When unset, every wallet gets `403` there. |

### Credentials Requiring Regular Rotation

The following variables contain sensitive credentials that should be rotated regularly for security:

- **`APP_SECRET`** — Used for signing operations; rotate every 90 days
- **`GMAIL_APP_PASSWORD`** — Rotate if compromised or every 180 days
- **`GOOGLE_CLIENT_SECRET`** — Rotate if compromised
- **`CLOUDINARY_API_SECRET`** — Rotate if compromised
- **`PAYSTACK_SECRET_KEY`** — Rotate if compromised
- **`STELLAR_SOROBAN_RPC_URL`** — May contain API keys in query params; treat as sensitive

### Best Practices

- Never commit `.env` files to version control
- Use environment-specific secrets management (AWS Secrets Manager, HashiCorp Vault, etc.)
- Restrict access to production environment variables
- Audit access to secrets regularly
- Use strong, randomly-generated values for `APP_SECRET` (minimum 32 characters)

---

## Type Reference

- **string**: Text value
- **number**: Integer or decimal number
- **boolean**: `true`, `false`, `1`, or `0`
- **enum**: One of a specific set of allowed values
- **URL**: Valid HTTP/HTTPS URL format
