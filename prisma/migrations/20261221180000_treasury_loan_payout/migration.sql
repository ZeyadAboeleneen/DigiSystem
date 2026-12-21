-- AlterTable
ALTER TABLE "treasury_moves" ADD COLUMN     "payout_id" UUID;

-- CreateIndex
CREATE UNIQUE INDEX "treasury_moves_payout_id_key" ON "treasury_moves"("payout_id");

-- AddForeignKey
ALTER TABLE "treasury_moves" ADD CONSTRAINT "treasury_moves_payout_id_fkey" FOREIGN KEY ("payout_id") REFERENCES "payouts"("id") ON DELETE SET NULL ON UPDATE CASCADE;

