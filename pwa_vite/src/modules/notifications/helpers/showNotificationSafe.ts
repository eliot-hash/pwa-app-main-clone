/// <reference lib="webworker" />

declare const self: ServiceWorkerGlobalScope;

interface NotificationPayload {
  title: string;
  options: NotificationOptions;
}

export const showNotificationSafe = async ({
  title,
  options,
}: NotificationPayload): Promise<void> => {
  try {
    await self.registration.showNotification(title, options);
  } catch (error) {
    console.error("[SW] showNotification failed:", error);
  }
};
