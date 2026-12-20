CREATE TABLE "key_spotlight_bids" (
  "id" TEXT NOT NULL,
  "keyId" TEXT NOT NULL,
  "wallet" TEXT NOT NULL,
  "amount" DECIMAL(30,7) NOT NULL,
  "epochId" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "key_spotlight_bids_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "key_spotlight_bids_keyId_epochId_amount_idx"
  ON "key_spotlight_bids"("keyId", "epochId", "amount" DESC);

CREATE INDEX "key_spotlight_bids_keyId_epochId_wallet_idx"
  ON "key_spotlight_bids"("keyId", "epochId", "wallet");
