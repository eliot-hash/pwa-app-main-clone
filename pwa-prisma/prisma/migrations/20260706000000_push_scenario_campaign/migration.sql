-- Push scenarios are scoped to a campaign so the list only returns the user's own.
ALTER TABLE "push_scenario_sets" ADD COLUMN "campaign_id" TEXT;

ALTER TABLE "push_scenario_sets"
  ADD CONSTRAINT "push_scenario_sets_campaign_id_fkey"
  FOREIGN KEY ("campaign_id") REFERENCES "campaigns"("id")
  ON DELETE CASCADE ON UPDATE CASCADE;

CREATE INDEX "push_scenario_sets_campaign_id_is_active_idx"
  ON "push_scenario_sets"("campaign_id", "is_active");
