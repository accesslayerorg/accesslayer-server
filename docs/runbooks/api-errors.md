# Runbook: High API Error Rate (`ApiHighErrorRate`)

## Threshold Justification

`> 1%` 5xx ratio for `5m` matches the `http_req_failed` ceiling (`rate<0.01`) defined in `loadtest/smoke.js` and `loadtest/soak.js`.

## Impact

User-facing reads or trades are failing with server errors.

## Triage & Diagnostics

1. Check `GET /api/v1/health/detailed` to confirm PostgreSQL and Redis connectivity.
2. Inspect structured server logs filtered by `level >= error` and recent `traceId` values.
3. Check whether errors correlate with a recent deploy, DB migration, or Soroban RPC outage (`/api/v1/metrics/rpc-pool`).

## Remediation

- **Bad deploy**: Roll back the latest release and verify error rate returns below 1%.
- **DB outage / pool exhaustion**: Verify PostgreSQL health, active connections, and slow queries; restart saturated pods only after confirming DB recovery.
- **Redis outage**: Confirm read endpoints degrade to DB; restart Redis if unresponsive.
- **Upstream RPC error**: Follow [rpc-pool.md](./rpc-pool.md).

## Escalation

Escalate to the on-call backend lead if the 5xx rate remains above 5% after 10 minutes.
