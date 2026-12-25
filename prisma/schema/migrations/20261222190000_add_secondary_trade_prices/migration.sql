SET lock_timeout = '5s';
SET statement_timeout = '30s';

CREATE TABLE "secondary_trade_prices" (
    "id" TEXT NOT NULL,
    "invoiceId" TEXT NOT NULL,
    "price" TEXT NOT NOT NULL,
    "amount" TEXT NOT NULL,
    "timestamp" TIMESTAMP(3) NOT NULL,
    "ledger" INTEGER NOT NULL,
    "transactionIndex" INTEGER NOT NULL,
    "txHash" TEXT NOT NULL,
    "eventIndex" INTEGER NOT NOT NULL,

    CONSTRAINT "secondary_trade_prices_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "secondary_trade_prices_txHash_eventIndex_key"
ON "secondary_trade_prices"("txHash", "eventIndex");

CREATE INDEX "secondary_trade_prices_invoiceId_timestamp_ledger_transacti_idx"
ON "secondary_trade_prices"("invoiceId", "timestamp", "ledger", "transactionIndex", "eventIndex", "id");
