-- Add per-PWA VAPID key columns to pwa_apps
ALTER TABLE "pwa_apps" ADD COLUMN "vapid_public_key" TEXT;
ALTER TABLE "pwa_apps" ADD COLUMN "vapid_private_key" TEXT;
ALTER TABLE "pwa_apps" ADD COLUMN "vapid_subject" TEXT;

-- Remove VAPID key columns from push_configs (PushConfig is now pure config)
-- `ALTER TABLE IF EXISTS`: на чистій БД таблиці push_configs ще немає (її ніколи
-- не створює жодна міграція, а наступна 20260508_push_scenarios її дропає) — без
-- IF EXISTS clean `migrate deploy` падає з 42P01. Guard робить ці DROP no-op на
-- чистій БД і не змінює поведінку там, де таблиця існує.
ALTER TABLE IF EXISTS "push_configs" DROP COLUMN IF EXISTS "vapid_public_key";
ALTER TABLE IF EXISTS "push_configs" DROP COLUMN IF EXISTS "vapid_private_key";
ALTER TABLE IF EXISTS "push_configs" DROP COLUMN IF EXISTS "vapid_subject";
