-- Add "verified" flag to pwa_apps (App Statistics → Verified App). Additive,
-- idempotent, non-destructive: existing rows default to false.
ALTER TABLE "pwa_apps" ADD COLUMN IF NOT EXISTS "verified" BOOLEAN NOT NULL DEFAULT false;
