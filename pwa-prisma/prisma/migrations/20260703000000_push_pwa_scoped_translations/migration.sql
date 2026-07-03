-- Push flow rework: PWA-scoped configs, per-push translations, event triggers.

-- CreateEnum
CREATE TYPE "PushScheduleType" AS ENUM ('daily', 'event');

-- ── push_scenario_sets: drop geo/global scoping, add schedule type ──────────────
DROP INDEX IF EXISTS "push_scenario_sets_scope_type_scope_value_is_active_idx";

ALTER TABLE "push_scenario_sets"
  DROP COLUMN "scope_type",
  DROP COLUMN "scope_value",
  DROP COLUMN "priority",
  ADD COLUMN "schedule_type" "PushScheduleType" NOT NULL DEFAULT 'daily';

CREATE INDEX "push_scenario_sets_schedule_type_is_active_idx"
  ON "push_scenario_sets"("schedule_type", "is_active");

-- ── pwa_apps: select a push config per PWA ──────────────────────────────────────
ALTER TABLE "pwa_apps" ADD COLUMN "push_config_id" TEXT;

ALTER TABLE "pwa_apps"
  ADD CONSTRAINT "pwa_apps_push_config_id_fkey"
  FOREIGN KEY ("push_config_id") REFERENCES "push_scenario_sets"("id")
  ON DELETE SET NULL ON UPDATE CASCADE;

-- ── push_scenario_rules: templates move into per-language translations ──────────
ALTER TABLE "push_scenario_rules"
  DROP COLUMN "title_template",
  DROP COLUMN "body_template",
  DROP COLUMN "base_language",
  DROP COLUMN "has_dynamic_variables";

-- ── replace auto-translation cache with explicit per-push translations ──────────
DROP TABLE "push_translation_cache";
DROP TYPE "PushTranslationStatus";

CREATE TABLE "push_rule_translations" (
    "id" TEXT NOT NULL,
    "rule_id" TEXT NOT NULL,
    "language" TEXT NOT NULL,
    "title_template" TEXT NOT NULL,
    "body_template" TEXT NOT NULL,
    "is_default" BOOLEAN NOT NULL DEFAULT false,
    CONSTRAINT "push_rule_translations_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "push_rule_translations_rule_id_language_key"
  ON "push_rule_translations"("rule_id", "language");
ALTER TABLE "push_rule_translations"
  ADD CONSTRAINT "push_rule_translations_rule_id_fkey"
  FOREIGN KEY ("rule_id") REFERENCES "push_scenario_rules"("id")
  ON DELETE CASCADE ON UPDATE CASCADE;

-- ── event triggers ──────────────────────────────────────────────────────────────
CREATE TABLE "push_scenario_triggers" (
    "id" TEXT NOT NULL,
    "scenario_set_id" TEXT NOT NULL,
    "condition_type" "PushConditionType" NOT NULL,
    "delay_minutes" INTEGER NOT NULL DEFAULT 5,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    CONSTRAINT "push_scenario_triggers_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "push_scenario_triggers_scenario_set_id_condition_type_key"
  ON "push_scenario_triggers"("scenario_set_id", "condition_type");
ALTER TABLE "push_scenario_triggers"
  ADD CONSTRAINT "push_scenario_triggers_scenario_set_id_fkey"
  FOREIGN KEY ("scenario_set_id") REFERENCES "push_scenario_sets"("id")
  ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE "push_trigger_translations" (
    "id" TEXT NOT NULL,
    "trigger_id" TEXT NOT NULL,
    "language" TEXT NOT NULL,
    "title_template" TEXT NOT NULL,
    "body_template" TEXT NOT NULL,
    "is_default" BOOLEAN NOT NULL DEFAULT false,
    CONSTRAINT "push_trigger_translations_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "push_trigger_translations_trigger_id_language_key"
  ON "push_trigger_translations"("trigger_id", "language");
ALTER TABLE "push_trigger_translations"
  ADD CONSTRAINT "push_trigger_translations_trigger_id_fkey"
  FOREIGN KEY ("trigger_id") REFERENCES "push_scenario_triggers"("id")
  ON DELETE CASCADE ON UPDATE CASCADE;

-- ── push_send_logs: allow logging event-trigger sends ───────────────────────────
ALTER TABLE "push_send_logs" ADD COLUMN "trigger_id" TEXT;
ALTER TABLE "push_send_logs"
  ADD CONSTRAINT "push_send_logs_trigger_id_fkey"
  FOREIGN KEY ("trigger_id") REFERENCES "push_scenario_triggers"("id")
  ON DELETE SET NULL ON UPDATE CASCADE;

-- DropEnum (no longer referenced)
DROP TYPE "PushScenarioScopeType";
