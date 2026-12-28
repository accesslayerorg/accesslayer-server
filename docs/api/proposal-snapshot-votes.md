# Snapshot-weighted proposal votes

Signed for/against/abstain votes on a governance proposal, weighted by the
wallet's key balance at the proposal's snapshot block (#1528). `:id` is the
proposal's internal `id`, because on-chain proposal ids are only unique per key.

## `POST /api/v1/proposals/:id/vote`

```json
{
   "wallet": "G...",
   "vote": "for",
   "signed_message": "<base64 Ed25519 signature>"
}
```

`vote` is `for`, `against` or `abstain`. `signed_message` is the wallet's
signature over the SHA-256 digest of this UTF-8 string:

```text
governance:vote:<proposal id>:<wallet>:<vote>
```

The signature authenticates the wallet, so no JWT is needed. A `201` returns
`proposal_id`, `wallet`, `vote`, `weight`, `snapshot_block` and `voted_at`.

| Status | Code                  | When                                                     |
| :----- | :-------------------- | :------------------------------------------------------- |
| `403`  | `FORBIDDEN`           | Invalid signature, or no keys held at the snapshot block |
| `404`  | `NOT_FOUND`           | Unknown proposal                                         |
| `409`  | `AlreadyVoted`        | The wallet already voted on this proposal                |
| `409`  | `VotingClosed`        | The proposal is resolved or past its voting end          |
| `409`  | `CONFLICT`            | The proposal has no snapshot block                       |
| `422`  | `VALIDATION_ERROR`    | Invalid request body                                     |
| `503`  | `SERVICE_UNAVAILABLE` | The snapshot block has not been indexed yet              |

## `GET /api/v1/proposals/:id/tally`

```json
{
   "success": true,
   "data": {
      "proposal_id": "clx...",
      "for_weight": "20.5",
      "against_weight": "9",
      "abstain_weight": "0.5",
      "total_voted_weight": "30",
      "total_supply_at_snapshot": "100",
      "snapshot_block": 500,
      "quorum_bps": 3000,
      "quorum_met": true,
      "voting_end": "2026-12-28T00:00:00.000Z"
   }
}
```

Weights are decimal strings, so balances keep full precision. Quorum is met when
`total_voted_weight / total_supply_at_snapshot >= quorum_bps / 10000`. Abstentions
count toward quorum.

## Where balances come from

Weight and supply are read from the indexed `balance_checkpoints`: the latest
checkpoint at or before the snapshot block. Horizon is not used because keys are
Soroban contract balances, which it does not expose, and its account endpoint
only returns current balances.

A holding that has not changed since before checkpoints were introduced (#1323)
has no checkpoint, so it counts as zero in both weight and supply.

These votes are stored in `proposal_snapshot_votes`, apart from the staked votes
cast through `/governance/proposals/:id/vote`. They do not change a proposal's
stored results or its closing status.
