-- Push splits are superseded by weighted variants inside a scenario's
-- rules/triggers (see 20260730000000_push_variants): a scenario with several
-- branches IS the split now. Drop the standalone split entities and the
-- per-subscriber sticky assignment (branch pick is deterministic by endpoint,
-- no stored state needed).

ALTER TABLE "push_subscribers" DROP CONSTRAINT IF EXISTS "push_subscribers_assigned_scenario_set_id_fkey";
ALTER TABLE "push_subscribers" DROP COLUMN IF EXISTS "assigned_scenario_set_id";

DROP TABLE IF EXISTS "push_split_items";
DROP TABLE IF EXISTS "push_splits";
