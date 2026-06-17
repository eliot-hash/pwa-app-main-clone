-- Drop the unique constraint on (session_id, pwa_app_id)
-- Repair: on db-push DBs the unique existed as an INDEX (DROP INDEX worked),
-- but on replay 20260508 creates it as a CONSTRAINT — DROP INDEX then fails with
-- 2BP01. Drop both forms with IF EXISTS: whichever exists will take effect.
ALTER TABLE "push_subscribers" DROP CONSTRAINT IF EXISTS "push_subscribers_session_id_pwa_app_id_key";
DROP INDEX IF EXISTS "push_subscribers_session_id_pwa_app_id_key";

-- Make session_id nullable
ALTER TABLE "push_subscribers" ALTER COLUMN "session_id" DROP NOT NULL;
