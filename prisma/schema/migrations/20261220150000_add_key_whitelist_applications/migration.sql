SET lock_timeout = '5s';
SET statement_timeout = '30s';

-- Whitelist applications submitted by wallets and reviewed by the key creator.
CREATE TABLE "key_whitelist_applications" (
  "id" TEXT NOT NULL,
  "creatorId" TEXT NOT NULL,
  "wallet" TEXT NOT NULL,
  "message" TEXT,
  "status" TEXT NOT NULL DEFAULT 'pending',
  "reason" TEXT,
  "reviewedBy" TEXT,
  "reviewedAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "key_whitelist_applications_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "key_whitelist_applications_creatorId_wallet_key" ON "key_whitelist_applications"("creatorId", "wallet");
CREATE INDEX "key_whitelist_applications_creatorId_status_createdAt_idx" ON "key_whitelist_applications"("creatorId", "status", "createdAt");
