-- AlterTable
ALTER TABLE "pwa_apps" ADD COLUMN     "bonus_preset_id" TEXT;

-- AlterTable
ALTER TABLE "pwa_contents" ADD COLUMN     "bonus" JSONB;

-- CreateTable
CREATE TABLE "bonus_presets" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "game_type" TEXT NOT NULL,
    "campaign_id" TEXT NOT NULL,
    "team_id" TEXT,
    "owner_id" TEXT,
    "is_deleted" BOOLEAN NOT NULL DEFAULT false,
    "asset_slots" JSONB NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "bonus_presets_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "pwa_bonuses" (
    "id" TEXT NOT NULL,
    "pwa_app_id" TEXT NOT NULL,
    "config" JSONB NOT NULL,
    "asset_overrides" JSONB,

    CONSTRAINT "pwa_bonuses_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "pwa_bonuses_pwa_app_id_key" ON "pwa_bonuses"("pwa_app_id");

-- AddForeignKey
ALTER TABLE "pwa_apps" ADD CONSTRAINT "pwa_apps_bonus_preset_id_fkey" FOREIGN KEY ("bonus_preset_id") REFERENCES "bonus_presets"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "bonus_presets" ADD CONSTRAINT "bonus_presets_campaign_id_fkey" FOREIGN KEY ("campaign_id") REFERENCES "campaigns"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "pwa_bonuses" ADD CONSTRAINT "pwa_bonuses_pwa_app_id_fkey" FOREIGN KEY ("pwa_app_id") REFERENCES "pwa_apps"("id") ON DELETE CASCADE ON UPDATE CASCADE;

