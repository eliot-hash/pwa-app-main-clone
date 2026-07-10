-- Causal unsubscribe attribution: stamp the send log whose delivery hit a
-- gone endpoint (cloud 410/404), so unsubscribes can be counted per scenario
-- straight from push_send_logs (scenario_set_id), not only per subscriber.
ALTER TABLE "push_send_logs" ADD COLUMN "unsubscribed_at" TIMESTAMP(3);
