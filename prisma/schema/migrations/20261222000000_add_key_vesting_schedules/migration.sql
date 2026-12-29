SET lock_timeout = '5s';
SET statement_timeout = '30s';

-- #1535: timestamp-based key vesting schedules and claim records.
-- Expand-only: new tables, no changes to existing vesting tables.

CREATE TABLE IF NOT EXISTS "key_vesting_schedules" (
    "id" TEXT NOT NULL,
    "keyId" TEXT NOT NULL,
    "wallet" TEXT NOT NULL,
    "totalAmount" DECIMAL(38,0) NOT NULL,
    "cliffAt" TIMESTAMP(3) NOT NULL,
    "durationSeconds" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "key_vesting_schedules_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "key_vesting_schedules_totalAmount_check" CHECK ("totalAmount" > 0),
    CONSTRAINT "key_vesting_schedules_durationSeconds_check" CHECK ("durationSeconds" > 0)
);

CREATE UNIQUE INDEX IF NOT EXISTS "key_vesting_schedules_keyId_wallet_key"
    ON "key_vesting_schedules"("keyId", "wallet");
CREATE INDEX IF NOT EXISTS "key_vesting_schedules_keyId_idx"
    ON "key_vesting_schedules"("keyId");
CREATE INDEX IF NOT EXISTS "key_vesting_schedules_wallet_idx"
    ON "key_vesting_schedules"("wallet");

CREATE TABLE IF NOT EXISTS "key_vesting_claims" (
    "id" TEXT NOT NULL,
    "scheduleId" TEXT NOT NULL,
    "keyId" TEXT NOT NULL,
    "wallet" TEXT NOT NULL,
    "amount" DECIMAL(38,0) NOT NULL,
    "txHash" TEXT NOT NULL,
    "ledger" INTEGER,
    "claimedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "key_vesting_claims_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "key_vesting_claims_amount_check" CHECK ("amount" > 0),
    CONSTRAINT "key_vesting_claims_scheduleId_fkey"
        FOREIGN KEY ("scheduleId") REFERENCES "key_vesting_schedules"("id")
        ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE INDEX IF NOT EXISTS "key_vesting_claims_scheduleId_idx"
    ON "key_vesting_claims"("scheduleId");
CREATE INDEX IF NOT EXISTS "key_vesting_claims_keyId_wallet_idx"
    ON "key_vesting_claims"("keyId", "wallet");
CREATE INDEX IF NOT EXISTS "key_vesting_claims_txHash_idx"
    ON "key_vesting_claims"("txHash");
