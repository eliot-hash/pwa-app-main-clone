/// <reference lib="webworker" />

import { trackPushEvent } from "./trackPushEvent";
import { getPushMetadata } from "./getPushMetadata";
import { showNotificationSafe } from "./showNotificationSafe";

export const handlePushEvent = (event: PushEvent) => {
  const { title, body, iconUrl, deeplink, sendLogId } = getPushMetadata(event.data);

  // Notification and tracking are independent: a display failure must not block analytics
  const notificationPromise = showNotificationSafe(title, {
    body,
    icon: iconUrl,
    data: {
      url: deeplink,
      sendLogId,
    },
  });

  const trackingPromise = trackPushEvent({ sendLogId, eventType: "opened" });

  event.waitUntil(
    Promise.allSettled([notificationPromise, trackingPromise]).then((results) => {
      results.forEach((result) => {
        if (result.status === "rejected") {
          console.error("[SW] push handler error:", result.reason);
        }
      });
    })
  );
};
