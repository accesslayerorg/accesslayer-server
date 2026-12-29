SET lock_timeout = '5s';
SET statement_timeout = '30s';

-- CreateTable
CREATE TABLE "mentions" (
    "id" TEXT NOT NULL,
    "source_type" TEXT NOT NULL,
    "source_id" TEXT NOT NULL,
    "handle" TEXT NOT NULL,
    "mentioned_user_id" TEXT NOT NULL,
    "read_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "mentions_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "mentions_source_type_source_id_handle_key" ON "mentions"("source_type", "source_id", "handle");

-- CreateIndex
CREATE INDEX "mentions_mentioned_user_id_read_at_created_at_idx" ON "mentions"("mentioned_user_id", "read_at", "created_at");

-- CreateIndex
CREATE INDEX "mentions_source_type_source_id_idx" ON "mentions"("source_type", "source_id");
