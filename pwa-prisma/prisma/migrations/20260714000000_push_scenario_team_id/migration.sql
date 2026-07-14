-- AlterTable: add team_id to push_scenario_sets (pairs with PushScenarioSet.teamId).
-- Lets push scenarios be scoped at the Team access level (createdBy = Own,
-- team_id = Team, campaign_id = Organization). Existing rows keep team_id NULL
-- and stay visible to their creator and to Organization-level users of the
-- campaign; team backfill is not possible for historical rows.
ALTER TABLE "push_scenario_sets" ADD COLUMN "team_id" TEXT;

-- AddForeignKey: nullable owner team, SET NULL on delete so removing a team does
-- not delete the campaign's scenario (mirrors domains/pixel_tokens team_id).
ALTER TABLE "push_scenario_sets"
  ADD CONSTRAINT "push_scenario_sets_team_id_fkey"
  FOREIGN KEY ("team_id") REFERENCES "teams"("id")
  ON DELETE SET NULL ON UPDATE CASCADE;

-- CreateIndex
CREATE INDEX "push_scenario_sets_team_id_idx" ON "push_scenario_sets"("team_id");
