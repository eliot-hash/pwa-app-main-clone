export const QUEUE_SCENARIO_DISPATCH = 'scenario-dispatch-queue';
export const QUEUE_PUSH_DELIVERY = 'push-delivery-queue';
// Event-triggered pushes (scheduleType=event): one delayed job per fired trigger.
export const QUEUE_PUSH_EVENT = 'push-event-queue';

export const DAILY_PUSH_LIMIT = 5;

// Web Push TTL (seconds): how long the push service (FCM/Mozilla/APNs) holds and
// retries delivery to an offline device before dropping. 24h — deliver same/next
// day or discard; avoids the web-push default (4 weeks = 2419200s) delivering
// stale funnel pushes long after they are relevant.
export const PUSH_TTL_SECONDS = 86400;
