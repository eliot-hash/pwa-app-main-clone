-- Runs BEFORE `prisma db push`, while the old pixel columns still exist.
-- Idempotent: WHERE-guards + column-existence checks make a re-run a no-op.

-- PixelToken: move the numeric Facebook pixel id out of the PK into `pixel_id`,
-- then give every row a real uuid id. The pixel_token_id FKs on pwa_apps /
-- event_logs are ON UPDATE CASCADE, so they follow the id change automatically.
ALTER TABLE "pixel-token-manager" ADD COLUMN IF NOT EXISTS pixel_id BIGINT;
-- Only cast bigint-safe numeric ids (real FB pixel ids are ~15-16 digits; cap at
-- 18 to stay under the bigint max of 9.2e18). Legacy/garbage ids that are longer
-- keep a NULL pixel_id and get a fresh uuid below — they were never valid pixels.
UPDATE "pixel-token-manager" SET pixel_id = id::bigint
  WHERE pixel_id IS NULL AND id ~ '^[0-9]{1,18}$';
UPDATE "pixel-token-manager" SET id = gen_random_uuid()::text
  WHERE id !~ '^[0-9a-f]{8}-[0-9a-f]{4}-';

DO $$
BEGIN
  -- Snapshot the single-pixel PWA link before db push drops pwa_apps.pixel_token_id.
  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'pwa_apps' AND column_name = 'pixel_token_id'
  ) THEN
    DROP TABLE IF EXISTS _mig_pwa_pixels;
    CREATE TABLE _mig_pwa_pixels AS
      SELECT id AS pwa_app_id, pixel_token_id
      FROM pwa_apps
      WHERE pixel_token_id IS NOT NULL;
  END IF;

  -- Snapshot the per-event pixel result before db push drops those columns.
  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'event_logs' AND column_name = 'pixel_id'
  ) THEN
    DROP TABLE IF EXISTS _mig_event_pixels;
    CREATE TABLE _mig_event_pixels AS
      SELECT id AS event_log_id, pixel_id AS pixel_token_id,
             status::text AS status, response_data, created_at
      FROM event_logs
      WHERE pixel_id IS NOT NULL;
  END IF;
END $$;
