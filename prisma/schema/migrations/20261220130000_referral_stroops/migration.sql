SET lock_timeout = '5s';
SET statement_timeout = '30s';

-- #1419: store referral rewards and tier multipliers as exact integers.
-- Expand-only: new nullable/backfilled columns are added alongside the legacy
-- Decimal/Float columns, which stay in place for the contract step.

ALTER TABLE "ReferralEvent"
    ADD COLUMN IF NOT EXISTS "amountStroops" BIGINT,
    ADD COLUMN IF NOT EXISTS "tierMultiplierBps" INTEGER NOT NULL DEFAULT 10000;

ALTER TABLE "referral_earnings"
    ADD COLUMN IF NOT EXISTS "amountStroops" BIGINT;

ALTER TABLE "ReferralHoldReward"
    ADD COLUMN IF NOT EXISTS "rewardStroops" BIGINT,
    ADD COLUMN IF NOT EXISTS "tierMultiplierBps" INTEGER NOT NULL DEFAULT 10000;

-- Backfill existing rows without value loss: Decimal(20,7) XLM values are
-- exact multiples of 1 stroop, and every stored multiplier is one of
-- 1.0 / 1.5 / 2.0 (10000 / 15000 / 20000 bps).

UPDATE "ReferralEvent"
SET "amountStroops" = ROUND("amount" * 10000000)::BIGINT,
    "tierMultiplierBps" = ROUND("tierMultiplier" * 10000)::INTEGER
WHERE "amountStroops" IS NULL;

UPDATE "referral_earnings"
SET "amountStroops" = ROUND("amount" * 10000000)::BIGINT
WHERE "amountStroops" IS NULL;

UPDATE "ReferralHoldReward"
SET "rewardStroops" = ROUND("rewardXlm" * 10000000)::BIGINT,
    "tierMultiplierBps" = ROUND("tierMultiplier" * 10000)::INTEGER
WHERE "rewardStroops" IS NULL;
