SET lock_timeout = '5s';
SET statement_timeout = '30s';

CREATE TABLE "key_fee_tiers" (
    "id" TEXT NOT NULL,
    "keyId" TEXT NOT NULL,
    "tierIndex" INTEGER NOT NULL,
    "volumeThreshold" DECIMAL(30,0) NOT NULL,
    "feeBps" INTEGER NOT NULL CHECK ("feeBps" BETWEEN 0 AND 10000),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "key_fee_tiers_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "key_fee_tiers_keyId_tierIndex_key" ON "key_fee_tiers"("keyId", "tierIndex");
CREATE INDEX "key_fee_tiers_keyId_idx" ON "key_fee_tiers"("keyId");
