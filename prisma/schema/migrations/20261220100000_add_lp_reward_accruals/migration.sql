SET lock_timeout = '5s';
SET statement_timeout = '30s';

-- CreateTable
CREATE TABLE "lp_reward_accruals" (
    "id" TEXT NOT NULL,
    "keyId" TEXT NOT NULL,
    "amount" DECIMAL(65,30) NOT NULL,
    "recordedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "lp_reward_accruals_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "lp_reward_accruals_keyId_recordedAt_idx" ON "lp_reward_accruals"("keyId", "recordedAt");
