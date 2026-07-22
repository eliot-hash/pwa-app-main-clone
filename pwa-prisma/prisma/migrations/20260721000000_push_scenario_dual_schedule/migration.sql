-- Push scenario dual-schedule: replace the exclusive `schedule_type` enum
-- (daily|event) with two independent boolean flags so a PWA can send both
-- scheduled and after-event pushes at the same time (AD-001). Backfill is
-- derived 1:1 from the old enum value, not from slots/triggers presence, so
-- prior send behaviour is preserved exactly for existing rows (AD-003).

-- AddColumn
ALTER TABLE "push_scenario_sets" ADD COLUMN "schedule_enabled" BOOLEAN NOT NULL DEFAULT true;
ALTER TABLE "push_scenario_sets" ADD COLUMN "event_enabled" BOOLEAN NOT NULL DEFAULT false;

-- Backfill: daily -> (true,false), event -> (false,true)
UPDATE "push_scenario_sets" SET "schedule_enabled" = true,  "event_enabled" = false WHERE "schedule_type" = 'daily';
UPDATE "push_scenario_sets" SET "schedule_enabled" = false, "event_enabled" = true  WHERE "schedule_type" = 'event';

-- Replace the old composite index with two independent ones
DROP INDEX "push_scenario_sets_schedule_type_is_active_idx";
CREATE INDEX "push_scenario_sets_schedule_enabled_is_active_idx" ON "push_scenario_sets"("schedule_enabled", "is_active");
CREATE INDEX "push_scenario_sets_event_enabled_is_active_idx" ON "push_scenario_sets"("event_enabled", "is_active");

-- DropColumn / DropEnum
-- NOTE: safe to apply only in the same deploy window as TASK-004 (push-service
-- read-gate) — see blueprint AD-005 / §7 risk #7. Applying this alone against a
-- DB still served by the old push-service code will break it at runtime.
ALTER TABLE "push_scenario_sets" DROP COLUMN "schedule_type";
DROP TYPE "PushScheduleType";
