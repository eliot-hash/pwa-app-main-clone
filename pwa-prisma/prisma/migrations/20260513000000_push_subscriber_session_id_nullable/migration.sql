-- Drop the unique constraint on (session_id, pwa_app_id)
-- Repair: на db-push-базах unique існував як ІНДЕКС (DROP INDEX працював),
-- а при реплеї 20260508 створює його як CONSTRAINT — DROP INDEX тоді падає
-- з 2BP01. Дропаємо обидва варіанти з IF EXISTS: спрацює той, що існує.
ALTER TABLE "push_subscribers" DROP CONSTRAINT IF EXISTS "push_subscribers_session_id_pwa_app_id_key";
DROP INDEX IF EXISTS "push_subscribers_session_id_pwa_app_id_key";

-- Make session_id nullable
ALTER TABLE "push_subscribers" ALTER COLUMN "session_id" DROP NOT NULL;
