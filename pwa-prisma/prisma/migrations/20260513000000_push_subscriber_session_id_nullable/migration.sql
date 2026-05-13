-- Drop the unique constraint on (session_id, pwa_app_id)
DROP INDEX IF EXISTS "push_subscribers_session_id_pwa_app_id_key";

-- Make session_id nullable
ALTER TABLE "push_subscribers" ALTER COLUMN "session_id" DROP NOT NULL;
