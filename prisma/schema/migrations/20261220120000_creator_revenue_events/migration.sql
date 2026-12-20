SET lock_timeout = '5s';
SET statement_timeout = '30s';

CREATE TABLE "creator_revenue_events" (
  "id" TEXT NOT NULL,
  "wallet" TEXT NOT NULL,
  "type" TEXT NOT NULL,
  "amount" DECIMAL(30,0) NOT NULL,
  "timestamp" TIMESTAMP(3) NOT NULL,
  "txHash" TEXT NOT NULL,
  "eventIndex" INTEGER NOT NULL DEFAULT 0,
  "sources" JSONB,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "creator_revenue_events_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "creator_revenue_events_txHash_eventIndex_key" ON "creator_revenue_events"("txHash", "eventIndex");
CREATE INDEX "creator_revenue_events_wallet_timestamp_id_idx" ON "creator_revenue_events"("wallet", "timestamp" DESC, "id" DESC);
