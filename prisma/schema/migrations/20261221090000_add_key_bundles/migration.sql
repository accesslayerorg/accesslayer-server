SET lock_timeout = '5s';
SET statement_timeout = '30s';

CREATE TABLE "KeyBundle" (
    "id" TEXT NOT NULL,
    "keyIds" TEXT[] NOT NULL,
    "creatorWallet" TEXT NOT NULL,
    "discountBps" INTEGER NOT NULL CHECK ("discountBps" BETWEEN 0 AND 10000),
    "expiryAt" TIMESTAMP(3) NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'active' CHECK ("status" IN ('active', 'purchasing', 'purchased', 'expired')),
    "buyerWallet" TEXT,
    "txHash" TEXT,
    "purchaseValidFrom" TIMESTAMP(3),
    "purchaseValidUntil" TIMESTAMP(3),
    "purchasedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "KeyBundle_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "KeyBundle_txHash_key" ON "KeyBundle"("txHash");
CREATE INDEX "KeyBundle_status_expiryAt_idx" ON "KeyBundle"("status", "expiryAt");
