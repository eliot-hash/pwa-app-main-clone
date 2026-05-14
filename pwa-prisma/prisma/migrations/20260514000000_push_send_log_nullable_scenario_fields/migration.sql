ALTER TABLE "push_send_logs" ALTER COLUMN "scenario_set_id" DROP NOT NULL;
ALTER TABLE "push_send_logs" ALTER COLUMN "slot_id" DROP NOT NULL;
ALTER TABLE "push_send_logs" ALTER COLUMN "rule_id" DROP NOT NULL;
ALTER TABLE "push_send_logs" ALTER COLUMN "condition_type" DROP NOT NULL;
