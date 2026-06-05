-- AlterTable
ALTER TABLE "balance_operations" ADD COLUMN "campaign_id" TEXT;
ALTER TABLE "crypto_payments" ADD COLUMN "campaign_id" TEXT;

-- Backfill campaign_id from the owning team (denormalized for campaign-level filtering)
UPDATE "balance_operations" AS bo
SET "campaign_id" = t."campaign_id"
FROM "teams" AS t
WHERE bo."team_id" = t."id";

UPDATE "crypto_payments" AS cp
SET "campaign_id" = t."campaign_id"
FROM "teams" AS t
WHERE cp."team_id" = t."id";

-- CreateIndex
CREATE INDEX "balance_operations_campaign_id_created_at_idx" ON "balance_operations"("campaign_id", "created_at");
CREATE INDEX "crypto_payments_campaign_id_status_idx" ON "crypto_payments"("campaign_id", "status");

-- AddForeignKey
ALTER TABLE "balance_operations" ADD CONSTRAINT "balance_operations_campaign_id_fkey" FOREIGN KEY ("campaign_id") REFERENCES "campaigns"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "crypto_payments" ADD CONSTRAINT "crypto_payments_campaign_id_fkey" FOREIGN KEY ("campaign_id") REFERENCES "campaigns"("id") ON DELETE SET NULL ON UPDATE CASCADE;
