-- CreateIndex
CREATE INDEX CONCURRENTLY "balance_checkpoints_keyId_holder_ledger_idx" ON "balance_checkpoints"("keyId", "holder", "ledger");
