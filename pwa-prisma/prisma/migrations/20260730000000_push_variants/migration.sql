-- Push variants (split-push branches inside one scenario).
-- Every rule/trigger now owns >=1 variant; translations move from the
-- rule/trigger onto the variant. Existing translations are preserved by
-- creating one weight-100 variant per rule/trigger (a single branch behaves
-- exactly like the old plain push).

-- ── Rule variants ────────────────────────────────────────────────────────────

CREATE TABLE "push_rule_variants" (
    "id" TEXT NOT NULL,
    "rule_id" TEXT NOT NULL,
    "weight" INTEGER NOT NULL DEFAULT 100,

    CONSTRAINT "push_rule_variants_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "push_rule_variants_rule_id_idx" ON "push_rule_variants"("rule_id");

ALTER TABLE "push_rule_variants" ADD CONSTRAINT "push_rule_variants_rule_id_fkey" FOREIGN KEY ("rule_id") REFERENCES "push_scenario_rules"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- One default variant per existing rule (reuse the rule id as the variant id —
-- ids are uuids, tables are disjoint, and it keeps the backfill join trivial).
INSERT INTO "push_rule_variants" ("id", "rule_id", "weight")
SELECT r."id", r."id", 100 FROM "push_scenario_rules" r;

-- Re-point rule translations at the variant.
ALTER TABLE "push_rule_translations" ADD COLUMN "variant_id" TEXT;
UPDATE "push_rule_translations" SET "variant_id" = "rule_id";
ALTER TABLE "push_rule_translations" ALTER COLUMN "variant_id" SET NOT NULL;

ALTER TABLE "push_rule_translations" DROP CONSTRAINT "push_rule_translations_rule_id_fkey";
DROP INDEX "push_rule_translations_rule_id_language_key";
ALTER TABLE "push_rule_translations" DROP COLUMN "rule_id";

CREATE UNIQUE INDEX "push_rule_translations_variant_id_language_key" ON "push_rule_translations"("variant_id", "language");
ALTER TABLE "push_rule_translations" ADD CONSTRAINT "push_rule_translations_variant_id_fkey" FOREIGN KEY ("variant_id") REFERENCES "push_rule_variants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- ── Trigger variants ─────────────────────────────────────────────────────────

CREATE TABLE "push_trigger_variants" (
    "id" TEXT NOT NULL,
    "trigger_id" TEXT NOT NULL,
    "weight" INTEGER NOT NULL DEFAULT 100,

    CONSTRAINT "push_trigger_variants_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "push_trigger_variants_trigger_id_idx" ON "push_trigger_variants"("trigger_id");

ALTER TABLE "push_trigger_variants" ADD CONSTRAINT "push_trigger_variants_trigger_id_fkey" FOREIGN KEY ("trigger_id") REFERENCES "push_scenario_triggers"("id") ON DELETE CASCADE ON UPDATE CASCADE;

INSERT INTO "push_trigger_variants" ("id", "trigger_id", "weight")
SELECT t."id", t."id", 100 FROM "push_scenario_triggers" t;

ALTER TABLE "push_trigger_translations" ADD COLUMN "variant_id" TEXT;
UPDATE "push_trigger_translations" SET "variant_id" = "trigger_id";
ALTER TABLE "push_trigger_translations" ALTER COLUMN "variant_id" SET NOT NULL;

ALTER TABLE "push_trigger_translations" DROP CONSTRAINT "push_trigger_translations_trigger_id_fkey";
DROP INDEX "push_trigger_translations_trigger_id_language_key";
ALTER TABLE "push_trigger_translations" DROP COLUMN "trigger_id";

CREATE UNIQUE INDEX "push_trigger_translations_variant_id_language_key" ON "push_trigger_translations"("variant_id", "language");
ALTER TABLE "push_trigger_translations" ADD CONSTRAINT "push_trigger_translations_variant_id_fkey" FOREIGN KEY ("variant_id") REFERENCES "push_trigger_variants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- ── Send-log variant attribution (A/B stats) ─────────────────────────────────

ALTER TABLE "push_send_logs" ADD COLUMN "rule_variant_id" TEXT;
ALTER TABLE "push_send_logs" ADD COLUMN "trigger_variant_id" TEXT;

ALTER TABLE "push_send_logs" ADD CONSTRAINT "push_send_logs_rule_variant_id_fkey" FOREIGN KEY ("rule_variant_id") REFERENCES "push_rule_variants"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "push_send_logs" ADD CONSTRAINT "push_send_logs_trigger_variant_id_fkey" FOREIGN KEY ("trigger_variant_id") REFERENCES "push_trigger_variants"("id") ON DELETE SET NULL ON UPDATE CASCADE;
