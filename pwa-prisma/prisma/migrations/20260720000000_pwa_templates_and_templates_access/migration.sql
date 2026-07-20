-- CreateEnum
CREATE TYPE "TemplateStatus" AS ENUM ('draft', 'published', 'archived');

-- AlterTable
ALTER TABLE "role_access_profiles" ADD COLUMN     "templates_access" "ResourceAccessLevel" NOT NULL DEFAULT 'Own';

-- CreateTable
CREATE TABLE "pwa_templates" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "status" "TemplateStatus" NOT NULL DEFAULT 'draft',
    "category" TEXT,
    "config" JSONB NOT NULL,
    "campaign_id" TEXT NOT NULL,
    "team_id" TEXT,
    "owner_id" TEXT,
    "created_by_campaign_user_id" TEXT,
    "created_by_team_user_id" TEXT,
    "is_deleted" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "pwa_templates_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "pwa_templates_campaign_id_team_id_idx" ON "pwa_templates"("campaign_id", "team_id");

-- AddForeignKey
ALTER TABLE "pwa_templates" ADD CONSTRAINT "pwa_templates_campaign_id_fkey" FOREIGN KEY ("campaign_id") REFERENCES "campaigns"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "pwa_templates" ADD CONSTRAINT "pwa_templates_team_id_fkey" FOREIGN KEY ("team_id") REFERENCES "teams"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "pwa_templates" ADD CONSTRAINT "pwa_templates_owner_id_fkey" FOREIGN KEY ("owner_id") REFERENCES "user_profiles"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "pwa_templates" ADD CONSTRAINT "pwa_templates_created_by_campaign_user_id_fkey" FOREIGN KEY ("created_by_campaign_user_id") REFERENCES "campaign_users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "pwa_templates" ADD CONSTRAINT "pwa_templates_created_by_team_user_id_fkey" FOREIGN KEY ("created_by_team_user_id") REFERENCES "team_users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

