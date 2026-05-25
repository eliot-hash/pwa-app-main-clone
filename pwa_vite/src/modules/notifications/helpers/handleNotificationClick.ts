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
      // Prefer visible window if multiple exist, otherwise take first
      const existing =
        windowClients.find((client) => client.visibilityState === "visible") || windowClients[0];

      if (existing) {
        // Focus the existing window first to make it active
        const focused = await existing.focus();
        // Navigate the window (works for cross-origin too, preserves history for Back button)
        return focused ? focused.navigate(targetUrl) : existing.navigate(targetUrl);
      }

      // If no PWA window exists at all, open a new one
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
