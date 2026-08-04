-- Stable branch order for split pushes. pickWeighted walks variants in a
-- stable order to map a subscriber's hash position onto a branch; ordering by
-- the uuid id reshuffled cohorts on every scenario edit (full-replace upsert
-- regenerates ids). `position` carries the panel's variant index instead, so
-- an edit that keeps the weights keeps every subscriber's branch.

ALTER TABLE "push_rule_variants" ADD COLUMN "position" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "push_trigger_variants" ADD COLUMN "position" INTEGER NOT NULL DEFAULT 0;

-- Backfill from the current effective order (ORDER BY id) so existing
-- assignments do not shift at rollout time.
UPDATE "push_rule_variants" v
SET "position" = sub.rn - 1
FROM (
  SELECT id, ROW_NUMBER() OVER (PARTITION BY rule_id ORDER BY id) AS rn
  FROM "push_rule_variants"
) sub
WHERE sub.id = v.id;

UPDATE "push_trigger_variants" v
SET "position" = sub.rn - 1
FROM (
  SELECT id, ROW_NUMBER() OVER (PARTITION BY trigger_id ORDER BY id) AS rn
  FROM "push_trigger_variants"
) sub
WHERE sub.id = v.id;
