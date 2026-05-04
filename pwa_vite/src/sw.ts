/// <reference lib="webworker" />
import { precacheAndRoute, cleanupOutdatedCaches } from 'workbox-precaching';

declare const self: ServiceWorkerGlobalScope;

precacheAndRoute(self.__WB_MANIFEST);
cleanupOutdatedCaches();

self.addEventListener('push', (event) => {
  if (!event.data) return;

  let payload: { title?: string; body?: string; deeplink?: string } = {};
  try {
    payload = event.data.json();
  } catch {
    payload = { title: 'Notification', body: event.data.text() };
  }

  event.waitUntil(
    self.registration.showNotification(payload.title || 'Notification', {
      body: payload.body || '',
      icon: '/placeholder.webp',
      badge: '/placeholder.webp',
      data: { deeplink: payload.deeplink },
    }),
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();

  const deeplink = event.notification.data?.deeplink;
  if (deeplink) {
    event.waitUntil(self.clients.openWindow(deeplink));
  }
});
