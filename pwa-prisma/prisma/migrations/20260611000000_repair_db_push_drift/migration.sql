-- ============================================================================
-- Repair: align the drift between migration history and schema.prisma.
--
-- Context: some objects (the cloak subsystem, campaign-billing tables, a few
-- columns/indexes/FKs) were historically created via `prisma db push` outside
-- migration history, while the legacy flows subsystem was instead created by
-- old migrations but long ago removed from the schema. Because of this a clean
-- `migrate deploy` produced a schema that did NOT match schema.prisma.
--
-- This migration was generated from `prisma migrate diff` (replayed DB → schema)
-- and made idempotent: on existing DBs (prod/dev, already in the final state)
-- every statement is a no-op; on a clean DB it brings the schema to the target.
-- Acceptance: afterwards `migrate diff` of a clean deploy against schema.prisma
-- must be empty.
-- ============================================================================

-- ---------- Cloak enums (db push only; already exist on prod) ----------
DO $$ BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'CloakStatus') THEN
        CREATE TYPE "CloakStatus" AS ENUM ('draft', 'published', 'archived');
    END IF;
END $$;

DO $$ BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'CloakPlatform') THEN
        CREATE TYPE "CloakPlatform" AS ENUM ('IOS', 'ANDROID_PC_MAC');
    END IF;
END $$;

DO $$ BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'CloakDirection') THEN
        CREATE TYPE "CloakDirection" AS ENUM ('PWA', 'LINK', 'APP');
    END IF;
END $$;

DO $$ BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'CloakRedirectType') THEN
        CREATE TYPE "CloakRedirectType" AS ENUM ('no_redirect', 'ext_browser_v1', 'ext_browser_v2', 'system');
    END IF;
END $$;

-- ---------- Missing enum values (db push only) ----------
ALTER TYPE "PwaStatus" ADD VALUE IF NOT EXISTS 'building';
ALTER TYPE "PwaStatus" ADD VALUE IF NOT EXISTS 'failed';

ALTER TYPE "Status" ADD VALUE IF NOT EXISTS 'staging';
ALTER TYPE "Status" ADD VALUE IF NOT EXISTS 'pending';
ALTER TYPE "Status" ADD VALUE IF NOT EXISTS 'error';

-- ---------- Legacy flows subsystem (exists only in old migrations) ----------
ALTER TABLE IF EXISTS "event_logs" DROP CONSTRAINT IF EXISTS "event_logs_flow_id_fkey";
ALTER TABLE IF EXISTS "flow_versions" DROP CONSTRAINT IF EXISTS "flow_versions_created_by_fkey";
ALTER TABLE IF EXISTS "flow_versions" DROP CONSTRAINT IF EXISTS "flow_versions_flow_id_fkey";
ALTER TABLE IF EXISTS "flows" DROP CONSTRAINT IF EXISTS "flows_active_version_id_fkey";
ALTER TABLE IF EXISTS "flows" DROP CONSTRAINT IF EXISTS "flows_campaign_id_fkey";
ALTER TABLE IF EXISTS "flows" DROP CONSTRAINT IF EXISTS "flows_created_by_campaign_user_id_fkey";
ALTER TABLE IF EXISTS "flows" DROP CONSTRAINT IF EXISTS "flows_created_by_team_user_id_fkey";
ALTER TABLE IF EXISTS "flows" DROP CONSTRAINT IF EXISTS "flows_pwa_app_id_fkey";
ALTER TABLE IF EXISTS "flows" DROP CONSTRAINT IF EXISTS "flows_team_id_fkey";
ALTER TABLE IF EXISTS "working_object_flow" DROP CONSTRAINT IF EXISTS "working_object_flow_flow_id_fkey";

DROP TABLE IF EXISTS "working_object_flow";
DROP TABLE IF EXISTS "flow_versions";
DROP TABLE IF EXISTS "flows";
DROP TYPE IF EXISTS "FlowStatus";

ALTER TABLE "event_logs" DROP COLUMN IF EXISTS "flow_id";

-- ---------- push_scenario_*: move time_local from slots to rules ----------
-- On replay the old uniques exist as a CONSTRAINT (from 20260508); on prod they
-- don't exist at all (db push created the final ones directly) — drop both forms.
ALTER TABLE "push_scenario_rules" DROP CONSTRAINT IF EXISTS "push_scenario_rules_slot_id_condition_type_key";
DROP INDEX IF EXISTS "push_scenario_rules_slot_id_condition_type_key";
ALTER TABLE "push_scenario_slots" DROP CONSTRAINT IF EXISTS "push_scenario_slots_scenario_set_id_day_of_week_time_local_key";
DROP INDEX IF EXISTS "push_scenario_slots_scenario_set_id_day_of_week_time_local_key";

ALTER TABLE "push_scenario_rules" ADD COLUMN IF NOT EXISTS "time_local" TEXT NOT NULL;
ALTER TABLE "push_scenario_slots" DROP COLUMN IF EXISTS "time_local";

-- ---------- Missing columns (db push only) ----------
ALTER TABLE "balance_operations" ADD COLUMN IF NOT EXISTS "initiated_by_name" TEXT;
ALTER TABLE "crypto_payments" ADD COLUMN IF NOT EXISTS "initiated_by_name" TEXT;
ALTER TABLE "crypto_payments" ADD COLUMN IF NOT EXISTS "invoice_url" TEXT;
ALTER TABLE "event_logs" ADD COLUMN IF NOT EXISTS "cloak_id" TEXT;
ALTER TABLE "pwa_apps" ADD COLUMN IF NOT EXISTS "cloak_id" TEXT;
ALTER TABLE "pwa_apps" ADD COLUMN IF NOT EXISTS "geos" TEXT[] DEFAULT ARRAY[]::TEXT[];
ALTER TABLE "pwa_comments" ADD COLUMN IF NOT EXISTS "date" TEXT;
ALTER TABLE "pwa_comments" ADD COLUMN IF NOT EXISTS "rating" INTEGER;

-- ---------- Redundant DB defaults from SQL migrations ----------
-- schema.prisma manages uuid()/updatedAt on the client side — DB defaults are
-- redundant. DROP DEFAULT is a no-op when no default exists.
ALTER TABLE "push_scenario_rules" ALTER COLUMN "id" DROP DEFAULT;
ALTER TABLE "push_scenario_sets" ALTER COLUMN "id" DROP DEFAULT;
ALTER TABLE "push_scenario_sets" ALTER COLUMN "updated_at" DROP DEFAULT;
ALTER TABLE "push_scenario_slots" ALTER COLUMN "id" DROP DEFAULT;
ALTER TABLE "push_send_logs" ALTER COLUMN "id" DROP DEFAULT;
ALTER TABLE "push_subscribers" ALTER COLUMN "session_id" DROP DEFAULT;
ALTER TABLE "push_subscribers" ALTER COLUMN "updated_at" DROP DEFAULT;
ALTER TABLE "push_translation_cache" ALTER COLUMN "id" DROP DEFAULT;
ALTER TABLE "push_translation_cache" ALTER COLUMN "updated_at" DROP DEFAULT;

-- ---------- Cloak subsystem (db push only) ----------
CREATE TABLE IF NOT EXISTS "cloaks" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "campaign_id" TEXT,
    "team_id" TEXT,
    "owner_id" TEXT,
    "domain_id" TEXT,
    "created_by_campaign_user_id" TEXT,
    "created_by_team_user_id" TEXT,
    "pwa_app_id" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "cloaks_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "cloak_segments" (
    "id" TEXT NOT NULL,
    "cloak_id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "geo" TEXT NOT NULL,

    CONSTRAINT "cloak_segments_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "cloak_branches" (
    "id" TEXT NOT NULL,
    "segment_id" TEXT NOT NULL,
    "platform" "CloakPlatform" NOT NULL,
    "direction" "CloakDirection" NOT NULL,
    "pwa_id" TEXT,
    "final_url" TEXT,
    "prelander_id" TEXT,
    "internal_lander" BOOLEAN NOT NULL DEFAULT false,
    "redirect_type" "CloakRedirectType" NOT NULL DEFAULT 'no_redirect',
    "split" JSONB,
    "sticky" JSONB,
    "paramsTemplate" JSONB,
    "carry_utms" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "cloak_branches_pkey" PRIMARY KEY ("id")
);

-- ---------- Campaign-billing tables (db push only) ----------
CREATE TABLE IF NOT EXISTS "campaign_balances" (
    "id" TEXT NOT NULL,
    "campaign_id" TEXT NOT NULL,
    "balance" DECIMAL(18,8) NOT NULL DEFAULT 0,
    "currency" TEXT NOT NULL DEFAULT 'USD',
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "campaign_balances_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "campaign_balance_operations" (
    "id" TEXT NOT NULL,
    "campaign_id" TEXT NOT NULL,
    "type" "BalanceOperationType" NOT NULL,
    "amount" DECIMAL(18,8) NOT NULL,
    "currency" TEXT NOT NULL DEFAULT 'USD',
    "balance_before" DECIMAL(18,8) NOT NULL,
    "balance_after" DECIMAL(18,8) NOT NULL,
    "status" "OperationStatus" NOT NULL DEFAULT 'completed',
    "reference_type" TEXT,
    "reference_id" TEXT,
    "created_by_id" TEXT,
    "created_by_name" TEXT,
    "initiated_by_name" TEXT,
    "reason" TEXT,
    "comment" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "campaign_balance_operations_pkey" PRIMARY KEY ("id")
);

-- ---------- Indexes ----------
CREATE INDEX IF NOT EXISTS "cloaks_campaign_id_team_id_idx" ON "cloaks"("campaign_id", "team_id");
CREATE UNIQUE INDEX IF NOT EXISTS "campaign_balances_campaign_id_key" ON "campaign_balances"("campaign_id");
CREATE INDEX IF NOT EXISTS "campaign_balance_operations_campaign_id_created_at_idx" ON "campaign_balance_operations"("campaign_id", "created_at");
CREATE INDEX IF NOT EXISTS "campaign_balance_operations_reference_type_reference_id_idx" ON "campaign_balance_operations"("reference_type", "reference_id");
CREATE UNIQUE INDEX IF NOT EXISTS "push_scenario_rules_slot_id_time_local_condition_type_key" ON "push_scenario_rules"("slot_id", "time_local", "condition_type");
CREATE UNIQUE INDEX IF NOT EXISTS "push_scenario_slots_scenario_set_id_day_of_week_key" ON "push_scenario_slots"("scenario_set_id", "day_of_week");

-- ---------- Foreign keys (guarded via pg_constraint; ADD CONSTRAINT has no IF NOT EXISTS) ----------
DO $$ BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'pwa_apps_cloak_id_fkey') THEN
        ALTER TABLE "pwa_apps" ADD CONSTRAINT "pwa_apps_cloak_id_fkey" FOREIGN KEY ("cloak_id") REFERENCES "cloaks"("id") ON DELETE SET NULL ON UPDATE CASCADE;
    END IF;
END $$;

DO $$ BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'cloaks_campaign_id_fkey') THEN
        ALTER TABLE "cloaks" ADD CONSTRAINT "cloaks_campaign_id_fkey" FOREIGN KEY ("campaign_id") REFERENCES "campaigns"("id") ON DELETE SET NULL ON UPDATE CASCADE;
    END IF;
END $$;

DO $$ BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'cloaks_created_by_campaign_user_id_fkey') THEN
        ALTER TABLE "cloaks" ADD CONSTRAINT "cloaks_created_by_campaign_user_id_fkey" FOREIGN KEY ("created_by_campaign_user_id") REFERENCES "campaign_users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
    END IF;
END $$;

DO $$ BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'cloaks_created_by_team_user_id_fkey') THEN
        ALTER TABLE "cloaks" ADD CONSTRAINT "cloaks_created_by_team_user_id_fkey" FOREIGN KEY ("created_by_team_user_id") REFERENCES "team_users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
    END IF;
END $$;

DO $$ BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'cloaks_owner_id_fkey') THEN
        ALTER TABLE "cloaks" ADD CONSTRAINT "cloaks_owner_id_fkey" FOREIGN KEY ("owner_id") REFERENCES "user_profiles"("id") ON DELETE SET NULL ON UPDATE CASCADE;
    END IF;
END $$;

DO $$ BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'cloaks_pwa_app_id_fkey') THEN
        ALTER TABLE "cloaks" ADD CONSTRAINT "cloaks_pwa_app_id_fkey" FOREIGN KEY ("pwa_app_id") REFERENCES "pwa_apps"("id") ON DELETE SET NULL ON UPDATE CASCADE;
    END IF;
END $$;

DO $$ BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'cloaks_team_id_fkey') THEN
        ALTER TABLE "cloaks" ADD CONSTRAINT "cloaks_team_id_fkey" FOREIGN KEY ("team_id") REFERENCES "teams"("id") ON DELETE SET NULL ON UPDATE CASCADE;
    END IF;
END $$;

DO $$ BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'cloak_segments_cloak_id_fkey') THEN
        ALTER TABLE "cloak_segments" ADD CONSTRAINT "cloak_segments_cloak_id_fkey" FOREIGN KEY ("cloak_id") REFERENCES "cloaks"("id") ON DELETE CASCADE ON UPDATE CASCADE;
    END IF;
END $$;

DO $$ BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'cloak_branches_segment_id_fkey') THEN
        ALTER TABLE "cloak_branches" ADD CONSTRAINT "cloak_branches_segment_id_fkey" FOREIGN KEY ("segment_id") REFERENCES "cloak_segments"("id") ON DELETE CASCADE ON UPDATE CASCADE;
    END IF;
END $$;

DO $$ BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'event_logs_cloak_id_fkey') THEN
        ALTER TABLE "event_logs" ADD CONSTRAINT "event_logs_cloak_id_fkey" FOREIGN KEY ("cloak_id") REFERENCES "cloaks"("id") ON DELETE SET NULL ON UPDATE CASCADE;
    END IF;
END $$;

DO $$ BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'push_subscribers_pwa_app_id_fkey') THEN
        ALTER TABLE "push_subscribers" ADD CONSTRAINT "push_subscribers_pwa_app_id_fkey" FOREIGN KEY ("pwa_app_id") REFERENCES "pwa_apps"("id") ON DELETE CASCADE ON UPDATE CASCADE;
    END IF;
END $$;

DO $$ BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'campaign_balances_campaign_id_fkey') THEN
        ALTER TABLE "campaign_balances" ADD CONSTRAINT "campaign_balances_campaign_id_fkey" FOREIGN KEY ("campaign_id") REFERENCES "campaigns"("id") ON DELETE CASCADE ON UPDATE CASCADE;
    END IF;
END $$;

DO $$ BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'campaign_balance_operations_campaign_id_fkey') THEN
        ALTER TABLE "campaign_balance_operations" ADD CONSTRAINT "campaign_balance_operations_campaign_id_fkey" FOREIGN KEY ("campaign_id") REFERENCES "campaigns"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
    END IF;
END $$;

-- ---------- Push FK: align ON DELETE semantics ----------
-- On replay the FKs created in 20260508 have no ON DELETE for slot/rule (NO ACTION),
-- but the schema requires SET NULL. Drop + re-add converges both paths to the target.
ALTER TABLE "push_scenario_slots" DROP CONSTRAINT IF EXISTS "push_scenario_slots_scenario_set_id_fkey";
ALTER TABLE "push_scenario_slots" ADD CONSTRAINT "push_scenario_slots_scenario_set_id_fkey" FOREIGN KEY ("scenario_set_id") REFERENCES "push_scenario_sets"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "push_scenario_rules" DROP CONSTRAINT IF EXISTS "push_scenario_rules_slot_id_fkey";
ALTER TABLE "push_scenario_rules" ADD CONSTRAINT "push_scenario_rules_slot_id_fkey" FOREIGN KEY ("slot_id") REFERENCES "push_scenario_slots"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "push_translation_cache" DROP CONSTRAINT IF EXISTS "push_translation_cache_rule_id_fkey";
ALTER TABLE "push_translation_cache" ADD CONSTRAINT "push_translation_cache_rule_id_fkey" FOREIGN KEY ("rule_id") REFERENCES "push_scenario_rules"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "push_send_logs" DROP CONSTRAINT IF EXISTS "push_send_logs_subscriber_id_fkey";
ALTER TABLE "push_send_logs" ADD CONSTRAINT "push_send_logs_subscriber_id_fkey" FOREIGN KEY ("subscriber_id") REFERENCES "push_subscribers"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "push_send_logs" DROP CONSTRAINT IF EXISTS "push_send_logs_slot_id_fkey";
ALTER TABLE "push_send_logs" ADD CONSTRAINT "push_send_logs_slot_id_fkey" FOREIGN KEY ("slot_id") REFERENCES "push_scenario_slots"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "push_send_logs" DROP CONSTRAINT IF EXISTS "push_send_logs_rule_id_fkey";
ALTER TABLE "push_send_logs" ADD CONSTRAINT "push_send_logs_rule_id_fkey" FOREIGN KEY ("rule_id") REFERENCES "push_scenario_rules"("id") ON DELETE SET NULL ON UPDATE CASCADE;
