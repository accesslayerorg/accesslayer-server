SET lock_timeout = '5s';
SET statement_timeout = '30s';

-- CreateTable
CREATE TABLE "key_price_snapshots" (
    "id" TEXT NOT NULL,
    "keyId" TEXT NOT NULL,
    "price" BIGINT NOT NULL,
    "supply" BIGINT NOT NULL DEFAULT 0,
    "direction" TEXT NOT NULL DEFAULT 'BUY',
    "recordedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "ledger" INTEGER,
    "txHash" TEXT,
    "eventIndex" INTEGER,
    "indexedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "key_price_snapshots_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "key_price_snapshots_keyId_recordedAt_idx" ON "key_price_snapshots"("keyId", "recordedAt");

-- CreateIndex
CREATE INDEX "key_price_snapshots_ledger_idx" ON "key_price_snapshots"("ledger");
