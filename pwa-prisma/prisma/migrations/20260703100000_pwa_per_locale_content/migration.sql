-- Per-locale PWA content: each translation carries its own name/description/
-- author/adsText/icon/gallery/comments; comments link to a content row.

-- AlterTable pwa_contents — per-locale fields
ALTER TABLE "pwa_contents"
  ADD COLUMN "author"       TEXT,
  ADD COLUMN "ads_text"     TEXT,
  ADD COLUMN "icon_url"     TEXT,
  ADD COLUMN "gallery_urls" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  ADD COLUMN "is_default"   BOOLEAN NOT NULL DEFAULT false;

-- AlterTable pwa_comments — link a comment to a locale content row + order
ALTER TABLE "pwa_comments"
  ADD COLUMN "order"      INTEGER,
  ADD COLUMN "content_id" TEXT;

ALTER TABLE "pwa_comments"
  ADD CONSTRAINT "pwa_comments_content_id_fkey"
  FOREIGN KEY ("content_id") REFERENCES "pwa_contents"("id")
  ON DELETE CASCADE ON UPDATE CASCADE;

-- AlterTable pwa_apps — comment generation config (stored, not executed yet)
ALTER TABLE "pwa_apps"
  ADD COLUMN "comment_generation_n"      INTEGER,
  ADD COLUMN "comment_generation_rating" DOUBLE PRECISION,
  ADD COLUMN "comment_generation_prompt" TEXT;
