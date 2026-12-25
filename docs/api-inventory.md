# API Route Inventory

This document lists the current HTTP endpoints exposed by the Access Layer Server.

**Base URL:** `/api/v1`

## Health Module

Routes for service availability checks and diagnostics.

| Method | Path               | Description                                                                                        |
| :----- | :----------------- | :------------------------------------------------------------------------------------------------- |
| `GET`  | `/health`          | Simple liveness check for load balancers and uptime monitors.                                      |
| `GET`  | `/health/ready`    | Readiness check that verifies critical dependencies.                                               |
| `GET`  | `/health/detailed` | Detailed diagnostics including system and database status. Admin or internal service key required. |

## Auth Module

Authentication and session-related endpoints.

| Method | Path             | Description                                        |
| :----- | :--------------- | :------------------------------------------------- |
| `POST` | `/auth/login`    | Authenticate a user and return a session response. |
| `POST` | `/auth/register` | Register a new user account.                       |

## Config Module

Public bootstrap configuration.

| Method | Path      | Description                                              |
| :----- | :-------- | :------------------------------------------------------- |
| `GET`  | `/config` | Return public protocol configuration for client startup. |

## Creators Module

Public creator discovery and stats endpoints.

- Request lifecycle reference: [`docs/creator-request-lifecycle.md`](./creator-request-lifecycle.md).

| Method | Path                       | Description                                           |
| :----- | :------------------------- | :---------------------------------------------------- |
| `GET`  | `/creators`                | List creators with pagination and filtering.          |
| `GET`  | `/creators/:id/stats`      | Return public stats for a specific creator.           |
| `GET`  | `/creators/:wallet/social` | Return on-chain synced social metadata for a creator. |

## Search Module

Global search across creator keys, creator profiles and transaction hashes (#1010).

- `GET /search` returns grouped overlay results: keys (top 3), creators (top 3) and transactions (top 1).
- Key results match on metadata name, symbol and description.
- Creator results match on display name and wallet-address prefix.
- Transaction results require an exact tx-hash match.
- The full-results endpoints use signed keyset cursors ordered by match relevance.

| Method | Path               | Description                                    |
| :----- | :----------------- | :--------------------------------------------- |
| `GET`  | `/search?q=`       | Grouped results for the client search overlay. |
| `GET`  | `/search/keys`     | Cursor-paginated full key search results.      |
| `GET`  | `/search/creators` | Cursor-paginated full creator search results.  |

## Webhooks Module

Manage trade webhooks for creator profiles.

- Trade webhooks reference (payload shape, retry behavior, delivery guarantees): [`docs/webhooks.md`](./webhooks.md).

| Method   | Path                                | Description                                   |
| :------- | :---------------------------------- | :-------------------------------------------- |
| `POST`   | `/creators/:id/webhooks`            | Register a new webhook for trade events.      |
| `GET`    | `/creators/:id/webhooks`            | List all registered webhooks for the creator. |
| `DELETE` | `/creators/:id/webhooks/:webhookId` | Delete a registered webhook.                  |

## Activity Module

Public activity feed endpoints.

| Method | Path        | Description                      |
| :----- | :---------- | :------------------------------- |
| `GET`  | `/activity` | Return the public activity feed. |

## Wallets Module

Wallet activity and trade history endpoints.

| Method | Path                         | Description                                                   |
| :----- | :--------------------------- | :------------------------------------------------------------ |
| `GET`  | `/wallets/:address/activity` | Return paginated trade history (buys and sells) for a wallet. |

## Referrals Module

Referral tier tracking and upgrade history indexed from `ReferralTierUpgraded`
events.

- Referral tier reference: [`docs/referral-tiers.md`](./referral-tiers.md).

| Method | Path                      | Description                                                            |
| :----- | :------------------------ | :--------------------------------------------------------------------- |
| `GET`  | `/referrals/tier`         | Current tier, cumulative volume, next threshold and reward rate (bps). |
| `GET`  | `/referrals/tier/history` | Cursor-paginated tier upgrade history for a wallet.                    |

Wallet-scoped referral reward earnings indexed from `ReferralRewardDistributed`
events.

- Referral earnings reference: [`docs/referral-earnings.md`](./referral-earnings.md).

| Method | Path                          | Description                                                      |
| :----- | :---------------------------- | :--------------------------------------------------------------- |
| `GET`  | `/referrals/:wallet/earnings` | Paginated referral earnings history with an optional date range. |
| `GET`  | `/referrals/:wallet/summary`  | Total earnings, tier 1/2/3 breakdown, and referred wallet count. |

## Ownership Module

Ownership lookup endpoints.

| Method | Path         | Description                                           |
| :----- | :----------- | :---------------------------------------------------- |
| `GET`  | `/ownership` | Look up key ownership by owner address or creator ID. |

## Contracts Module

Centralised Soroban contract interaction service (#899).

- Service reference (retry, error classification, tracking, events): [`docs/soroban-contract-service.md`](./soroban-contract-service.md).

| Method | Path              | Description                                                            |
| :----- | :---------------- | :--------------------------------------------------------------------- |
| `POST` | `/contracts/call` | Submit a signed contract transaction through the centralised pipeline. |

## Metrics Module

Operational metrics for background work.

| Method | Path                 | Description                                   |
| :----- | :------------------- | :-------------------------------------------- |
| `GET`  | `/metrics/queues`    | Return queue depth metrics for worker queues. |
| `GET`  | `/metrics/retention` | Prometheus retention deletion counter.        |

## Admin Module

Restricted administrative endpoints.

| Method  | Path                           | Description                                          |
| :------ | :----------------------------- | :--------------------------------------------------- |
| `PATCH` | `/admin/creators/:id/metadata` | Update creator metadata such as verification state.  |
| `POST`  | `/admin/indexer/replay`        | Trigger an indexer replay job.                       |
| `GET`   | `/admin/flash-loan-violations` | Flash loan violations by wallet frequency (#938).    |
| `GET`   | `/admin/sell-blocks`           | Cursor-paginated same-ledger sell blocks (#1273).    |
| `GET`   | `/admin/sell-blocks/summary`   | Sell-block counts grouped by wallet and key (#1273). |

## Staking Module

Staking reward multiplier tiers and position calculations (#942).

| Method | Path                                      | Description                                                                               |
| :----- | :---------------------------------------- | :---------------------------------------------------------------------------------------- |
| `GET`  | `/staking/multiplier-tiers`               | Return all staking reward multiplier tiers with lock periods and multipliers (cached 5m). |
| `GET`  | `/staking/positions/:id/effective-weight` | Return the weighted stake calculation for a specific position.                            |
| `GET`  | `/staking/positions/:id`                  | Return a single staking position with embedded tier data and effective weight.            |
| `GET`  | `/staking/positions`                      | List staking positions with embedded tier data.                                           |

## Governance Module

Snapshot governance proposals (#878). Voting weight is the voter's staked
balance frozen at the proposal's snapshot block, so keys moved after creation
cannot change a vote's weight. Quorum is checked when the proposal closes and
the status transitions `active` → `passed` / `failed` / `quorum_not_met`.

| Method | Path                               | Description                                                                                  |
| :----- | :--------------------------------- | :------------------------------------------------------------------------------------------- |
| `GET`  | `/governance/proposals`            | List proposals with vote tallies and status (filter by `status`, `keyId`; cursor-paginated). |
| `POST` | `/governance/proposals`            | Create a proposal and freeze snapshot voting weights (requires the key creator's JWT).       |
| `POST` | `/governance/proposals/:id/vote`   | Cast a vote weighted by the wallet's snapshot staked balance (requires JWT).                 |
| `GET`  | `/governance/proposals/escalating` | List proposals currently in quorum escalation (#935).                                        |

Signed votes weighted by key balance at the snapshot block (#1528). See
[Snapshot-weighted proposal votes](./api/proposal-snapshot-votes.md).

| Method | Path                   | Description                                                            |
| :----- | :--------------------- | :--------------------------------------------------------------------- |
| `POST` | `/proposals/:id/vote`  | Record a signed for/against/abstain vote.                              |
| `GET`  | `/proposals/:id/tally` | Return weight per vote type and quorum against supply at the snapshot. |

## Traders Module

Volume fee discount tiers and trader 30-day rolling volume lookups (#1030).

| Method | Path                        | Description                                                                                              |
| :----- | :-------------------------- | :------------------------------------------------------------------------------------------------------- |
| `GET`  | `/traders/:wallet/discount` | Return current volume discount tier, discount bps, and 30-day rolling volume for any wallet (cached 5m). |

## Whitelist Module

Early-access whitelist status check and management endpoints (#1084).

- Whitelist status query for a wallet on a creator key (cached 30s in Redis).
- Cache invalidates on `WalletWhitelisted` and `WalletRemovedFromWhitelist` on-chain events.
- Bulk check endpoint for multi-wallet pre-flight verification.

| Method   | Path                              | Description                                                                       |
| :------- | :-------------------------------- | :-------------------------------------------------------------------------------- |
| `GET`    | `/keys/:key_id/whitelist/:wallet` | Return `is_whitelisted` and `whitelist_mode_enabled` flags for a wallet on a key. |
| `POST`   | `/keys/:key_id/whitelist/check`   | Bulk check whitelist status for up to 100 wallets (`{ wallets: [] }`).            |
| `GET`    | `/keys/:keyId/whitelist`          | Return synced whitelist entries for the key (creator JWT required).               |
| `POST`   | `/keys/:keyId/whitelist`          | Bulk add wallets to key whitelist (creator JWT required).                         |
| `DELETE` | `/keys/:keyId/whitelist/:wallet`  | Remove a wallet from key whitelist (creator JWT required).                        |

## Key Leaderboard

Wallet rankings are indexed from `LeaderboardUpdated` contract events and
cached for 60 seconds. The cache is invalidated when a new event is indexed.

| Method | Path                                       | Description                                            |
| :----- | :----------------------------------------- | :----------------------------------------------------- |
| `GET`  | `/keys/:key_id/leaderboard?metric=&limit=` | Ranked wallets for `volume`, `pnl`, or `holding_days`. |
| `GET`  | `/keys/:key_id/leaderboard/:wallet`        | Wallet rank and score for all three metrics.           |

## Pending On-Chain Operations

Some state-changing endpoints record the local change while the matching
Soroban contract call is not submitted yet. Those records carry a pending
marker (a `status` column or a non-terminal proposal state) instead of being
reported as on-chain, and the endpoint returns `202 Accepted`. Nothing is
reported as done until a transaction hash exists.

| Method   | Path                                      | Behavior                                                                                                                             |
| :------- | :---------------------------------------- | :----------------------------------------------------------------------------------------------------------------------------------- |
| `POST`   | `/admin/oracle/callers`                   | Records the caller with status `pending` (202). The `add_approved_caller` call is not submitted.                                     |
| `DELETE` | `/admin/oracle/callers/:address`          | Marks the caller `removing` (202) instead of deleting it. The `remove_approved_caller` call is not submitted.                        |
| `POST`   | `/admin/acl`                              | Records the entry with status `pending` (202). The `whitelist_contract` call is not submitted.                                       |
| `DELETE` | `/admin/acl/:contractId`                  | Marks the entry `removing` (202) instead of deleting it. The `revoke_contract` call is not submitted.                                |
| `POST`   | `/admin/proposals/:id/sign`               | At threshold the proposal moves to `pending_execution` (202); it is approved, not executed. The config-change call is not submitted. |
| `POST`   | `/keys/:keyId/proposals/:proposalId/vote` | Records the vote as `pending` (202) without changing the proposal tally. The `cast_vote` call is not submitted.                      |
| `POST`   | `/keys/:keyId/buyback`                    | Records a `pending` buyback and zeroes the holder position (202). The XLM payout is not submitted.                                   |
| `POST`   | `/keys/:keyId/burn`                       | Returns `501 NOT_IMPLEMENTED`; nothing is recorded because the burn cannot be reconciled safely.                                     |

Read-only handlers that still reach a Soroban RPC view through a TODO
(`admin/key-sync.service.ts`, `admin/key-snapshot.service.ts`,
`creators/creator-holders.service.ts`, `protocol/protocol.routes.ts`,
`keys/key-poll-weight.service.ts`) do not write a database change before the
call, so they are out of scope here.

---

## Root and Miscellaneous

Endpoints outside the `/api/v1` namespace.

| Method | Path          | Description                                      |
| :----- | :------------ | :----------------------------------------------- |
| `GET`  | `/`           | Redirect to `/api-docs`.                         |
| `GET`  | `/api-docs`   | Interactive API documentation.                   |
| `GET`  | `/test-email` | Diagnostic endpoint for testing email transport. |
