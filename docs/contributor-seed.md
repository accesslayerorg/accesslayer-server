# Local seed and fixture guide

A clean clone needs three users plus their wallets and creator profiles to
exercise most flows (creator list, profile read, ownership-gated update).
The repo ships an idempotent seed script that creates exactly that state so
contributors do not need to copy production-like data.

## What gets seeded

One command (`pnpm db:seed`) populates every domain below. The seed is
deterministic (fixed timestamps, ids and tx hashes, no randomness) and
idempotent (every write is an upsert on a stable key), so running it twice
produces identical data with no duplicates.

| Domain     | Data                                                                                                          |
| ---------- | ------------------------------------------------------------------------------------------------------------- |
| Accounts   | 3 users, Stellar wallets, creator profiles                                                                    |
| Keys       | 10 trades (buys and sells), holdings (`KeyOwnership`) derived from them, price snapshots, `circulatingSupply` |
| Social     | follows (and wallet follows), threaded + moderated comments, push notification subscriptions, activity feed   |
| Staking    | multiplier tiers 1-3 and 3 staking positions                                                                  |
| Governance | 1 active proposal on `alice` with 2 votes weighted by staked balance                                          |
| Referrals  | Alice's referral code, two referees (Charlie has converted with a fee event, Bob is pending), referral tier   |

Balances are internally consistent: each holding equals the net of that
wallet's trades, each key's `circulatingSupply` equals the sum of its
holdings, stakes never exceed the staker's holding, and vote weight equals
the voter's staked balance.

### Seeded accounts

| Email                        | Wallet address   | Creator handle | Notes                                                                                 |
| ---------------------------- | ---------------- | -------------- | ------------------------------------------------------------------------------------- |
| `alice.creator@example.test` | `GA7XLM…ALICE`   | `alice`        | Verified creator, referrer, staker and voter. Use for happy-path flows.               |
| `bob.creator@example.test`   | `GA7XLM…BOB00`   | `bob`          | Unverified creator; pending referee. Useful for permission and verification flows.    |
| `charlie.fan@example.test`   | `GA7XLM…CHARLIE` | `charlie`      | Fan/holder and converted referee. Use as the "wrong wallet" in ownership-gated tests. |

All three share the password `localdev-password-1`. The wallet addresses are
obviously fake placeholders and cannot collide with real Stellar accounts.

## Running the seed

The code lives in [`prisma/seed/`](../prisma/seed) split by domain
(`users`, `keys`, `social`, `staking`, `governance`, `referrals`); all
data is declared in [`plan.ts`](../prisma/seed/plan.ts).

```sh
pnpm db:up        # local Postgres
pnpm migrate      # apply migrations
pnpm generate     # Prisma client
pnpm db:seed      # seed (also runs via `prisma migrate reset`)
```

**Production guard:** the seed throws and exits non-zero when `NODE_ENV`,
`MODE`, `APP_ENV` or `VERCEL_ENV` is `production`. There is no override.

CI runs the seed against a real Postgres, verifies the consistency rules
(`prisma/seed/verify.ts`), re-runs it and checks that no row counts changed.

## Resetting and re-seeding

The fastest way to a known-good state is `prisma migrate reset`, which drops
the schema, re-applies migrations, and runs the seed (via the `prisma.seed` hook in
`package.json`):

```sh
pnpm exec prisma migrate reset --force
```

To skip the seed, do it in two steps:

```sh
pnpm exec prisma migrate reset --force --skip-seed
pnpm db:seed
```

## Adding fixtures for a new flow

When you ship a feature that needs new fixture data:

1. Add the data to [`prisma/seed/plan.ts`](../prisma/seed/plan.ts) and a writer in the matching domain file.
2. Use `upsert` with a stable unique key so re-runs stay idempotent.
3. Document any new account in this file's table.
4. Avoid real PII — `*.test` emails and synthetic wallet addresses are fine.

## Common scenarios

- **Test the creator list endpoint:**
  `GET /api/v1/creators` returns Alice and Bob (Charlie's profile is also
  included since the seed gives every user a creator profile).
- **Test ownership-gated profile update:**
  `PUT /api/v1/creators/alice/profile` with header
  `x-wallet-address: GA7XLM…ALICE` succeeds; the same request with
  `x-wallet-address: GA7XLM…CHARLIE` returns `403 FORBIDDEN`.
- **Test wallet-not-mapped path:**
  Send any request with a wallet address that is not in `SEED_USERS` —
  ownership middleware returns `401 UNAUTHORIZED`.
