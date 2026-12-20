SET lock_timeout = '5s';
SET statement_timeout = '30s';

-- AlterTable
-- Guarded so the column is only added when the outbox table exists and the
-- column is not already present.
ALTER TABLE IF EXISTS "OutboxEvent" ADD COLUMN IF NOT EXISTS "requestId" TEXT;
