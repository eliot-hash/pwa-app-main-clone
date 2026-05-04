-- Add per-PWA VAPID key columns to pwa_apps
ALTER TABLE "pwa_apps" ADD COLUMN "vapid_public_key" TEXT;
ALTER TABLE "pwa_apps" ADD COLUMN "vapid_private_key" TEXT;
ALTER TABLE "pwa_apps" ADD COLUMN "vapid_subject" TEXT;

-- Remove VAPID key columns from push_configs (PushConfig is now pure config)
ALTER TABLE "push_configs" DROP COLUMN IF EXISTS "vapid_public_key";
ALTER TABLE "push_configs" DROP COLUMN IF EXISTS "vapid_private_key";
ALTER TABLE "push_configs" DROP COLUMN IF EXISTS "vapid_subject";
