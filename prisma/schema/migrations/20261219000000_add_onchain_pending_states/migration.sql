SET lock_timeout = '5s';
SET statement_timeout = '30s';

-- Pending states for handlers whose contract call is not submitted yet.
-- A row must never imply the chain applied a change that was not sent.

-- Oracle approved callers
ALTER TABLE IF EXISTS "OracleCaller"
    ADD COLUMN IF NOT EXISTS "status" TEXT NOT NULL DEFAULT 'pending',
    ADD COLUMN IF NOT EXISTS "txHash" TEXT;

-- ACL whitelist
ALTER TABLE IF EXISTS "acl_whitelist"
    ADD COLUMN IF NOT EXISTS "status" TEXT NOT NULL DEFAULT 'pending',
    ADD COLUMN IF NOT EXISTS "txHash" TEXT;

-- Governance proposal votes
ALTER TABLE IF EXISTS "proposal_votes"
    ADD COLUMN IF NOT EXISTS "status" TEXT NOT NULL DEFAULT 'pending',
    ADD COLUMN IF NOT EXISTS "txHash" TEXT;

-- Multisig proposals
ALTER TABLE IF EXISTS "multisig_proposals"
    ADD COLUMN IF NOT EXISTS "txHash" TEXT;

-- Holder buyback payouts
ALTER TABLE IF EXISTS "KeyBuyback"
    ADD COLUMN IF NOT EXISTS "status" TEXT NOT NULL DEFAULT 'pending';
