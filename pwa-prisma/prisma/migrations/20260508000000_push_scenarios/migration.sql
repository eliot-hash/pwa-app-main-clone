-- Baseline repair: push_subscribers was historically created via `db push`, not
-- by a migration, so on a clean DB it does not yet exist and the ALTERs below
-- would fail with 42P01. CREATE ... IF NOT EXISTS recreates the pre-this-migration
-- structure (final schema minus the 8 columns added below) — on existing DBs where
-- the table already exists it is a no-op; on a clean DB it provides the base that
-- the ALTERs below bring to the final state.
CREATE TABLE IF NOT EXISTS "push_subscribers" (
  "id"           TEXT NOT NULL,
  "pwa_app_id"   TEXT NOT NULL,
  "endpoint"     TEXT NOT NULL,
  "p256dh"       TEXT NOT NULL,
  "auth_key"     TEXT NOT NULL,
  "lang"         TEXT,
  "timezone"     TEXT,
  "is_active"    BOOLEAN NOT NULL DEFAULT true,
  "last_seen_at" TIMESTAMP(3),
  "created_at"   TIMESTAMP(3) NOT NULL DEFAULT NOW(),
  CONSTRAINT "push_subscribers_pkey" PRIMARY KEY ("id")
);

-- Drop old push campaign tables and config
ALTER TABLE "pwa_apps" DROP COLUMN IF EXISTS "push_config_id";
DROP TABLE IF EXISTS "push_analytics";
DROP TABLE IF EXISTS "push_triggers";
DROP TABLE IF EXISTS "push_contents";
DROP TABLE IF EXISTS "push_segments";
DROP TABLE IF EXISTS "push_campaigns";
DROP TABLE IF EXISTS "push_configs";
DROP TYPE IF EXISTS "PushCampaignType";
DROP TYPE IF EXISTS "PushCampaignStatus";

-- Update push_subscribers: drop old columns, add new ones
ALTER TABLE "push_subscribers"
  DROP COLUMN IF EXISTS "locale",
  DROP COLUMN IF EXISTS "device_os";

ALTER TABLE "push_subscribers"
  ADD COLUMN IF NOT EXISTS "session_id"       TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS "geo"              TEXT,
  ADD COLUMN IF NOT EXISTS "has_install"      BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS "has_registration" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS "has_deposit"      BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS "is_push_enabled"  BOOLEAN NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS "last_event_at"    TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "updated_at"       TIMESTAMP(3) NOT NULL DEFAULT NOW();

-- Drop old unique constraint and add new ones
ALTER TABLE "push_subscribers" DROP CONSTRAINT IF EXISTS "push_subscribers_endpoint_pwa_app_id_key";
ALTER TABLE "push_subscribers" DROP CONSTRAINT IF EXISTS "push_subscribers_endpoint_key";
ALTER TABLE "push_subscribers" ADD CONSTRAINT "push_subscribers_endpoint_key" UNIQUE ("endpoint");
ALTER TABLE "push_subscribers" ADD CONSTRAINT "push_subscribers_session_id_pwa_app_id_key" UNIQUE ("session_id", "pwa_app_id");
CREATE INDEX IF NOT EXISTS "push_subscribers_pwa_app_id_is_active_idx" ON "push_subscribers"("pwa_app_id", "is_active");

-- New enums
CREATE TYPE "PushScenarioScopeType" AS ENUM ('global', 'geo', 'pwa');
CREATE TYPE "PushConditionType"     AS ENUM ('install_no_reg', 'reg_no_dep', 'dep_exists');
CREATE TYPE "PushTranslationStatus" AS ENUM ('pending', 'done', 'failed');
CREATE TYPE "PushDeliveryStatus"    AS ENUM ('queued', 'sent', 'failed', 'skipped');

-- PushScenarioSet
CREATE TABLE "push_scenario_sets" (
  "id"          TEXT NOT NULL DEFAULT gen_random_uuid()::text,
  "name"        TEXT NOT NULL,
  "scope_type"  "PushScenarioScopeType" NOT NULL,
  "scope_value" TEXT,
  "priority"    INTEGER NOT NULL DEFAULT 0,
  "is_active"   BOOLEAN NOT NULL DEFAULT true,
  "created_by"  TEXT NOT NULL,
  "updated_by"  TEXT,
  "created_at"  TIMESTAMP(3) NOT NULL DEFAULT NOW(),
  "updated_at"  TIMESTAMP(3) NOT NULL DEFAULT NOW(),
  CONSTRAINT "push_scenario_sets_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "push_scenario_sets_scope_type_scope_value_is_active_idx"
  ON "push_scenario_sets"("scope_type", "scope_value", "is_active");

-- PushScenarioSlot
CREATE TABLE "push_scenario_slots" (
  "id"              TEXT NOT NULL DEFAULT gen_random_uuid()::text,
  "scenario_set_id" TEXT NOT NULL,
  "day_of_week"     INTEGER NOT NULL,
  "time_local"      TEXT NOT NULL,
  "is_active"       BOOLEAN NOT NULL DEFAULT true,
  CONSTRAINT "push_scenario_slots_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "push_scenario_slots_scenario_set_id_day_of_week_time_local_key"
    UNIQUE ("scenario_set_id", "day_of_week", "time_local"),
  CONSTRAINT "push_scenario_slots_scenario_set_id_fkey"
    FOREIGN KEY ("scenario_set_id") REFERENCES "push_scenario_sets"("id") ON DELETE CASCADE
);

-- PushScenarioRule
CREATE TABLE "push_scenario_rules" (
  "id"                    TEXT NOT NULL DEFAULT gen_random_uuid()::text,
  "slot_id"               TEXT NOT NULL,
  "condition_type"        "PushConditionType" NOT NULL,
  "title_template"        TEXT NOT NULL,
  "body_template"         TEXT NOT NULL,
  "base_language"         TEXT NOT NULL DEFAULT 'en',
  "has_dynamic_variables" BOOLEAN NOT NULL DEFAULT false,
  "is_active"             BOOLEAN NOT NULL DEFAULT true,
  CONSTRAINT "push_scenario_rules_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "push_scenario_rules_slot_id_condition_type_key"
    UNIQUE ("slot_id", "condition_type"),
  CONSTRAINT "push_scenario_rules_slot_id_fkey"
    FOREIGN KEY ("slot_id") REFERENCES "push_scenario_slots"("id") ON DELETE CASCADE
);

-- PushTranslationCache
CREATE TABLE "push_translation_cache" (
  "id"               TEXT NOT NULL DEFAULT gen_random_uuid()::text,
  "rule_id"          TEXT NOT NULL,
  "language_code"    TEXT NOT NULL,
  "translated_title" TEXT NOT NULL,
  "translated_body"  TEXT NOT NULL,
  "status"           "PushTranslationStatus" NOT NULL DEFAULT 'pending',
  "updated_at"       TIMESTAMP(3) NOT NULL DEFAULT NOW(),
  CONSTRAINT "push_translation_cache_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "push_translation_cache_rule_id_language_code_key"
    UNIQUE ("rule_id", "language_code"),
  CONSTRAINT "push_translation_cache_rule_id_fkey"
    FOREIGN KEY ("rule_id") REFERENCES "push_scenario_rules"("id") ON DELETE CASCADE
);

-- PushSendLog
CREATE TABLE "push_send_logs" (
  "id"                TEXT NOT NULL DEFAULT gen_random_uuid()::text,
  "subscriber_id"     TEXT NOT NULL,
  "scenario_set_id"   TEXT NOT NULL,
  "slot_id"           TEXT NOT NULL,
  "rule_id"           TEXT NOT NULL,
  "pwa_app_id"        TEXT NOT NULL,
  "geo"               TEXT,
  "language"          TEXT,
  "condition_type"    "PushConditionType" NOT NULL,
  "scheduled_for_utc" TIMESTAMP(3) NOT NULL,
  "sent_at"           TIMESTAMP(3),
  "open_at"           TIMESTAMP(3),
  "click_at"          TIMESTAMP(3),
  "delivery_status"   "PushDeliveryStatus" NOT NULL DEFAULT 'queued',
  "conversion_type"   TEXT,
  "conversion_at"     TIMESTAMP(3),
  CONSTRAINT "push_send_logs_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "push_send_logs_subscriber_id_fkey"
    FOREIGN KEY ("subscriber_id") REFERENCES "push_subscribers"("id") ON DELETE CASCADE,
  CONSTRAINT "push_send_logs_slot_id_fkey"
    FOREIGN KEY ("slot_id") REFERENCES "push_scenario_slots"("id"),
  CONSTRAINT "push_send_logs_rule_id_fkey"
    FOREIGN KEY ("rule_id") REFERENCES "push_scenario_rules"("id")
);
CREATE INDEX "push_send_logs_pwa_app_id_scheduled_for_utc_idx"
  ON "push_send_logs"("pwa_app_id", "scheduled_for_utc");
CREATE INDEX "push_send_logs_subscriber_id_scheduled_for_utc_idx"
  ON "push_send_logs"("subscriber_id", "scheduled_for_utc");
