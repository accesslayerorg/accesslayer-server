SET lock_timeout = '5s';
SET statement_timeout = '30s';

-- CreateTable
CREATE TABLE "proposal_snapshot_votes" (
    "id" TEXT NOT NULL,
    "proposalId" TEXT NOT NULL,
    "wallet" TEXT NOT NULL,
    "vote" TEXT NOT NULL,
    "weight" DECIMAL(20,7) NOT NULL,
    "snapshotLedger" INTEGER NOT NULL,
    "signature" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "proposal_snapshot_votes_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "proposal_snapshot_votes_proposalId_wallet_key" ON "proposal_snapshot_votes"("proposalId", "wallet");
