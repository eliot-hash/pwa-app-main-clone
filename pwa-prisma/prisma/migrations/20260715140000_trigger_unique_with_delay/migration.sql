-- Allow several triggers with the same condition as long as the delay differs
-- (e.g. reg_no_dep after 30m AND after 60m). Only same-condition+same-delay
-- duplicates remain rejected.
DROP INDEX "push_scenario_triggers_scenario_set_id_condition_type_key";

CREATE UNIQUE INDEX "push_scenario_triggers_set_condition_delay_key" ON "push_scenario_triggers"("scenario_set_id", "condition_type", "delay_minutes");
