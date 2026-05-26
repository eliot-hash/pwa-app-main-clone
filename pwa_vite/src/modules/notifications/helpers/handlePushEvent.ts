import { trackPushEvent } from "./trackPushEvent";
import { getPushMetadata } from "./getPushMetadata";
import { showNotificationSafe } from "./showNotificationSafe";

export const handlePushEvent = (event: PushEvent) => {
  const pushData = getPushMetadata(event.data);

  const notificationOptions = {
    body: pushData.body,
    icon: pushData.iconUrl,
    requireInteraction: true,
    data: {
      url: pushData.deeplink,
      sendLogId: pushData.sendLogId,
    },
  };

  const notificationPromise = showNotificationSafe({
    title: pushData.title,
    options: notificationOptions,
  });

  const trackingPromise = trackPushEvent({
    sendLogId: pushData.sendLogId,
    eventType: "opened",
  });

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
