-- DropForeignKey
ALTER TABLE "pwa_bonuses" DROP CONSTRAINT "pwa_bonuses_pwa_app_id_fkey";

-- AlterTable
ALTER TABLE "bonus_presets" ADD COLUMN     "config" JSONB,
ADD COLUMN     "main_locale" TEXT;

-- AlterTable
ALTER TABLE "pwa_contents" DROP COLUMN "bonus";

-- DropTable
DROP TABLE "pwa_bonuses";

-- CreateTable
CREATE TABLE "bonus_preset_contents" (
    "id" TEXT NOT NULL,
    "bonus_preset_id" TEXT NOT NULL,
    "locale" TEXT NOT NULL,
    "is_default" BOOLEAN NOT NULL DEFAULT false,
    "bonus" JSONB,

    CONSTRAINT "bonus_preset_contents_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "bonus_preset_contents_bonus_preset_id_locale_key" ON "bonus_preset_contents"("bonus_preset_id", "locale");

-- AddForeignKey
ALTER TABLE "bonus_preset_contents" ADD CONSTRAINT "bonus_preset_contents_bonus_preset_id_fkey" FOREIGN KEY ("bonus_preset_id") REFERENCES "bonus_presets"("id") ON DELETE CASCADE ON UPDATE CASCADE;
