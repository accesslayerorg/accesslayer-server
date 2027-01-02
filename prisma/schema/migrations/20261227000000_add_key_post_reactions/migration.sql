SET lock_timeout = '5s';
SET statement_timeout = '30s';

CREATE TABLE "key_post_reactions" (
    "id" TEXT NOT NULL,
    "key_id" TEXT NOT NULL,
    "post_id" TEXT NOT NULL,
    "wallet" TEXT NOT NULL,
    "emoji" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "key_post_reactions_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "key_post_reactions_wallet_post_id_key" ON "key_post_reactions"("wallet", "post_id");
CREATE INDEX "key_post_reactions_key_id_post_id_idx" ON "key_post_reactions"("key_id", "post_id");
