-- Push delivery-funnel tracking.
-- delivered_at: set when the client service worker confirms the push was delivered
-- (POST /push/track eventType=delivered). Distinct from sent_at (cloud accepted).
ALTER TABLE "push_send_logs" ADD COLUMN "delivered_at" TIMESTAMP(3);

-- unsubscribed_at: set when a subscription is pruned as gone (cloud 410/404),
-- alongside is_active=false, so unsubscribe is trackable as an event, not just a flag.
ALTER TABLE "push_subscribers" ADD COLUMN "unsubscribed_at" TIMESTAMP(3);
