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

        // updating iframe or window.location based on standalone state
        existing.postMessage({ type: "SW_NAVIGATE", url: targetUrl });

        return;
      }

      // if no clients exist, open the app root with the deeplink parameter
      const urlToOpen = new URL("/", self.location.origin);
      urlToOpen.searchParams.set("deeplink", targetUrl);

      return self.clients.openWindow(urlToOpen.toString());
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
