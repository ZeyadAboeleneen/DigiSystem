-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "EngagementStatus" ADD VALUE 'offer_sent';
ALTER TYPE "EngagementStatus" ADD VALUE 'lost';

-- AlterTable
ALTER TABLE "engagements" ADD COLUMN     "follow_up_at" DATE;

-- CreateTable
CREATE TABLE "client_links" (
    "id" UUID NOT NULL,
    "client_id" UUID NOT NULL,
    "token_hash" TEXT NOT NULL,
    "expires_at" TIMESTAMPTZ NOT NULL,
    "revoked_at" TIMESTAMPTZ,
    "created_by" UUID,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "client_links_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "client_links_token_hash_key" ON "client_links"("token_hash");

-- CreateIndex
CREATE INDEX "client_links_client_id_idx" ON "client_links"("client_id");

-- AddForeignKey
ALTER TABLE "client_links" ADD CONSTRAINT "client_links_client_id_fkey" FOREIGN KEY ("client_id") REFERENCES "clients"("id") ON DELETE CASCADE ON UPDATE CASCADE;

