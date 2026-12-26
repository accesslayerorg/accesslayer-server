SET lock_timeout = '5s';
SET statement_timeout = '30s';

-- CreateTable
CREATE TABLE "key_circuit_breaker_log" (
    "id" TEXT NOT NULL,
    "keyId" TEXT NOT NULL,
    "action" TEXT NOT NULL,
    "velocityPct" DECIMAL(20,6),
    "thresholdPct" DECIMAL(20,6),
    "actorWallet" TEXT,
    "metadata" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "key_circuit_breaker_log_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "key_circuit_breaker_log_keyId_createdAt_idx" ON "key_circuit_breaker_log"("keyId", "createdAt");

-- CreateIndex
CREATE INDEX "key_circuit_breaker_log_action_createdAt_idx" ON "key_circuit_breaker_log"("action", "createdAt");
