-- AlterTable: add team_id to domains (pairs with TASK-001 Domain.teamId)
ALTER TABLE "domains" ADD COLUMN "team_id" TEXT;

-- AddForeignKey
ALTER TABLE "domains" ADD CONSTRAINT "domains_team_id_fkey" FOREIGN KEY ("team_id") REFERENCES "teams"("id") ON DELETE SET NULL ON UPDATE CASCADE;
