# Runbook: High API Latency (`ApiReadLatencyHigh`, `ApiWriteLatencyHigh`, `ApiSearchLatencyHigh`)

## Threshold Justification

Thresholds match `loadtest/smoke.js` and `loadtest/soak.js`:

- Read routes: `p95 > 300ms` for `5m`
- Write routes: `p95 > 600ms` for `5m`
- Search (`GET /v1/keys/search`): `p95 > 400ms` for `5m`

## Impact

Degraded user experience and increased risk of client timeouts during trading bursts.

## Triage & Diagnostics

1. Check slow-request logs emitted by `slowRequestLoggerMiddleware`.
2. Inspect `GET /api/v1/metrics/cache-warm` and Redis availability (cache misses shift load to Postgres).
3. Check PostgreSQL CPU, connection pool saturation, and missing/bloated indexes.
4. Check `GET /api/v1/metrics/rpc-pool` for elevated Soroban RPC latency.

## Remediation

- Warm or restore Redis cache if hit ratio dropped.
- Cancel runaway queries and investigate query plans (`src/utils/query-plan.utils.ts`).
- Scale API instances if CPU-bound under legitimate traffic.
- Temporarily tighten query-cost governor limits if abusive traffic is detected.

## Escalation

Escalate to database/infrastructure owner if p95 exceeds 2x threshold for 15 minutes.
