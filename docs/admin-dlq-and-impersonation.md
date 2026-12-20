# Admin Operator Tools: DLQ, Priority Queues, and Impersonation

Endpoints covering the indexer dead-letter queue (`#1341`), outbox priorities (`#1341`), and read-only impersonation (`#1342`). All routes are mounted under `/api/v1/admin` (tables below show paths relative to that prefix) and require an admin JWT (`role: "admin"`). Missing/invalid tokens return `401`; non-admin roles return `403`.

## Second-Factor Claim (`mfa_at`)

Starting an impersonation session requires a recent second-factor authentication timestamp issued by the identity provider as `mfa_at` (Unix epoch seconds).

- **Freshness window:** Must be no older than **300 seconds (5 minutes)** relative to server time.
- **Failure mode:** Missing `mfa_at`, non-numeric/future-skewed values outside tolerance, or stale timestamps cause `POST /admin/impersonate` to return `403`.
- **Scope note:** This service does not perform MFA challenges itself; verify clock skew (NTP) between the IdP and API nodes.

## Dead-Letter Queue (`IndexerDLQ`)

Failed indexer jobs and exhausted outbox deliveries (persisted with `jobType` `outbox:<event type>`) are stored in `IndexerDLQ`.

| Method   | Path                    | Purpose & Status Contracts                                                                                                                                          |
| -------- | ----------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `GET`    | `/admin/dlq`            | List live entries (oldest first). Filters: `queue` (`jobType`), `error` (substring match), `cursor`, `limit` (max `100`). Returns per-queue `depth` and oldest age. |
| `POST`   | `/admin/dlq/:id/replay` | Replay one entry. `404` if missing; `409` if already replayed or currently claimed.                                                                                 |
| `POST`   | `/admin/dlq/replay`     | Batch replay up to `500` entries selected by `ids`, `queue`, or `error` (at least one selector required).                                                           |
| `DELETE` | `/admin/dlq/:id`        | Permanently remove an entry. Requires `{ "reason": "..." }` (min 10 chars). Delete and audit log commit atomically in one transaction.                              |

### Replay & Metrics Behavior

- **Idempotent completion:** Successful replay sets `replayedAt` and excludes the row from future replays. Failed replays keep the row live and record `FAILED: <message>` in `lastReplayOutcome`.
- **Race safety:** Entries are claimed via a compare-and-set (CAS) update on `replayCount` before invoking the handler so concurrent admin replays cannot double-execute.
- **Handler registration:** Register handlers with `registerDlqReplayHandler(jobType, handler)` in `src/modules/admin/dlq-replay.registry.ts`. Unregistered types record `NO_HANDLER` and remain live.
- **Queue metrics:** `GET /api/v1/metrics/queues` exposes DLQ entries with `state: "dlq"`, `depth`, and `oldestAgeSeconds`. Because `syncDLQQueueMetrics()` is not yet invoked on a schedule, attach it to a worker/cron before relying on alerts.

## Outbox Priorities

Outbox records carry a `priority` of `critical`, `normal`, or `bulk`, defaulting by event `type`:

- `critical`: prefixes `settlement`, `order_fill`, or `alert`
- `bulk`: prefixes `bulk_` or `backfill`
- `normal`: all other event types

Polling drains `critical` first, then `normal`, and caps `bulk` at **10 rows per cycle** to prevent backlog starvation. Events reaching **10 attempts** stop polling and move to `IndexerDLQ`.

> **Deployment constraint:** Run **one** outbox publisher instance per deployment while rows remain unlocked; multiple active publishers can duplicate work or race on attempt increments.

## Read-Only Impersonation

Short-lived, read-only support sessions allow operators to inspect user-visible state without mutating accounts.

| Method   | Path                 | Body                            | Response (`200`)                                                    |
| -------- | -------------------- | ------------------------------- | ------------------------------------------------------------------- |
| `POST`   | `/admin/impersonate` | `{ "walletAddress", "reason" }` | `{ sessionId, token, targetWallet, expiresAt, readOnly: true }`     |
| `DELETE` | `/admin/impersonate` | `{ "sessionId", "reason"? }`    | Ends session immediately. `404` if unknown; `409` if already ended. |

### Enforcement Rules

- **TTL:** Bearer token authenticates as `targetWallet` for **15 minutes**.
- **HTTP methods:** Only `GET`, `HEAD`, and `OPTIONS` are allowed; all other methods return `403`.
- **Blocked namespaces:** `/admin`, `/auth`, `/api-keys`, `/export`, `/exports`, `/signing`, `/webhooks`, and `/account` are always denied.
- **Headers & audit:** Responses include `X-Impersonated-By: admin`. Every request is audited with method, path, and allow/deny outcome.
- **Live revocation:** Session status is checked per request, so `DELETE /admin/impersonate` revokes access immediately.
- **Notifications:** Target users are emailed on explicit revocation or expiry detection. Because expiry is currently evaluated on the next incoming request, end-of-TTL emails can lag until traffic hits; add a scheduled sweeper for timely alerts.

**Schema:** `ImpersonationSession` (`prisma/schema/admin-impersonation.prisma`)

**Migration:** `20261124000500_add_impersonation_sessions`

## Known Gaps & Follow-Ups

1. **MFA issuance:** No 2FA challenge/issuance exists in this repo; enforce IdP `mfa_at` claims and verify token clock skew.
2. **Unregistered replay handlers:** DLQ replay stays inert (`NO_HANDLER`) until indexers register handlers in `src/modules/admin/dlq-replay.registry.ts`.
3. **Expiry sweeper:** No background sweeper currently marks expired `ImpersonationSession` rows or triggers proactive expiry emails.
