-- Add per-PWA VAPID key columns to pwa_apps
ALTER TABLE "pwa_apps" ADD COLUMN "vapid_public_key" TEXT;
ALTER TABLE "pwa_apps" ADD COLUMN "vapid_private_key" TEXT;
ALTER TABLE "pwa_apps" ADD COLUMN "vapid_subject" TEXT;

-- Remove VAPID key columns from push_configs (PushConfig is now pure config)
-- `ALTER TABLE IF EXISTS`: on a clean DB the push_configs table does not exist yet
-- (no migration ever creates it, and the next one, 20260508_push_scenarios, drops it) —
-- without IF EXISTS a clean `migrate deploy` fails with 42P01. The guard makes these
-- DROPs a no-op on a clean DB and does not change behavior where the table exists.
ALTER TABLE IF EXISTS "push_configs" DROP COLUMN IF EXISTS "vapid_public_key";
ALTER TABLE IF EXISTS "push_configs" DROP COLUMN IF EXISTS "vapid_private_key";
ALTER TABLE IF EXISTS "push_configs" DROP COLUMN IF EXISTS "vapid_subject";
