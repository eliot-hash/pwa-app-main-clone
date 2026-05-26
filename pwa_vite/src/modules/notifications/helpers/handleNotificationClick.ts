/// <reference lib="webworker" />

import { trackPushEvent } from "./trackPushEvent";

declare const self: ServiceWorkerGlobalScope;

export const handleNotificationClick = (event: NotificationEvent) => {
  const notification = event.notification;
  const targetUrl = notification.data?.url || "/";
  const sendLogId = notification.data?.sendLogId;

  notification.close();

  const trackingPromise = trackPushEvent({ sendLogId, eventType: "clicked" });

  const navigationPromise = self.clients
    .matchAll({ type: "window", includeUncontrolled: true })
    .then(async (windowClients) => {
      const existing =
        windowClients.find((client) => client.visibilityState === "visible") || windowClients[0];

      if (existing) {
        const windowClient = existing as WindowClient;
        await windowClient.focus();

        // navigate() is experimental and not universally supported
        // fallback to postMessage so the app handles routing itself
        if ("navigate" in windowClient) {
          try {
            return await (existing as WindowClient).navigate(targetUrl);
          } catch {
            existing.postMessage({ type: "SW_NAVIGATE", url: targetUrl });
          }
        } else {
          existing.postMessage({ type: "SW_NAVIGATE", url: targetUrl });
        }

        return;
      }

      return self.clients.openWindow(targetUrl);
    });

  event.waitUntil(
    Promise.allSettled([trackingPromise, navigationPromise]).then((results) => {
      results.forEach((result) => {
        if (result.status === "rejected") {
          console.error("[SW] notificationclick handler error:", result.reason);
        }
      });
    })
  );
};
