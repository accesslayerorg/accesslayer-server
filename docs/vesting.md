# Vesting

## Claim endpoint

`POST /api/v1/vesting/:keyId/claim`

- Requires JWT auth; claims as the authenticated wallet.
- Computes claimable amount from the schedule and latest indexed ledger.
- Runs in a single DB transaction: read schedule/ledger, guarded `claimedKeys` update, claim history insert, and activity insert.
- The update is guarded on the previous `claimedKeys` value (`updateMany` with expected `claimedKeys`) so concurrent requests cannot double-claim.
- If a concurrent claim wins the guard, the losing request returns `409 CONFLICT` with `"Vesting claim already in progress"`.
- Cache invalidation happens only after the transaction commits.
- Response shape is unchanged: `{ "claimed": string, "claimableAmount": string }`.

On-chain submission/confirmation is tracked separately (see #1197); this endpoint records an optimistic claim row.
