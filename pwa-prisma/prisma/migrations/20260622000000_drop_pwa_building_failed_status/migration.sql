-- Remove the `building` and `failed` PWA statuses now that pwa-builder is gone
-- (pwa-router serves PWAs dynamically — there is no build step). Existing rows in
-- those states are remapped to `draft` before the enum is recreated.

-- 1. Remap existing data off the values being dropped.
UPDATE "pwa_apps" SET "status" = 'draft' WHERE "status" IN ('building', 'failed');

-- 2. Recreate the enum without `building` / `failed`.
ALTER TYPE "PwaStatus" RENAME TO "PwaStatus_old";

CREATE TYPE "PwaStatus" AS ENUM ('draft', 'published', 'archived', 'expired');

ALTER TABLE "pwa_apps" ALTER COLUMN "status" DROP DEFAULT;
ALTER TABLE "pwa_apps"
  ALTER COLUMN "status" TYPE "PwaStatus" USING ("status"::text::"PwaStatus");
ALTER TABLE "pwa_apps" ALTER COLUMN "status" SET DEFAULT 'draft';

DROP TYPE "PwaStatus_old";
