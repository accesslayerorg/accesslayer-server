# Runbook: Soroban RPC Pool Degradation (`RpcAllEndpointsDown`, `RpcEndpointLatencyHigh`, `RpcFailoverSpike`)

## Threshold Justification

- `RpcAllEndpointsDown`: 0 healthy endpoints in `rpc_endpoint_up` for 2m halts on-chain reads and indexing.
- `RpcEndpointLatencyHigh`: `> 2s` exceeds normal RPC simulation/query timeout budgets.
- `RpcFailoverSpike`: `> 10` failover/ejection/hedge events in 10m signals unstable upstream nodes.

## Impact

`check_access` simulations, transaction submissions, and ledger indexing degrade or fall back to cached/indexed state.

## Triage & Diagnostics

1. Check `GET /api/v1/metrics/rpc-pool` for endpoint health, latency, and failover `reason` (`lag`, `error_rate`, `connection_error`, `hedge`).
2. Verify Stellar network status and upstream RPC provider status pages.
3. Confirm endpoint URLs and credentials in runtime configuration.

## Remediation

- Remove unhealthy endpoints or promote backup Soroban RPC URLs in environment configuration.
- Confirm circuit breakers recover and `rpc_endpoint_up == 1` for at least two healthy endpoints.
- Monitor indexer lag ([indexer-lag.md](./indexer-lag.md)) during catch-up.

## Escalation

Escalate to infrastructure lead and notify RPC provider support if all endpoints remain down beyond 5 minutes.
