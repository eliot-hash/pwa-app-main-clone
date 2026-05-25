/// <reference lib="webworker" />

declare const self: ServiceWorkerGlobalScope;

export const showNotificationSafe = async (
  title: string,
  options: NotificationOptions
): Promise<void> => {
  try {
    await self.registration.showNotification(title, options);
  } catch (error) {
    console.error(
      "[SW] showNotification failed (icon may be unreachable), retrying without icon:",
      error
    );

    try {
      // eslint-disable-next-line @typescript-eslint/no-unused-vars
      const { icon: _icon, ...rest } = options;
      await self.registration.showNotification(title, rest);
    } catch (retryErr) {
      console.error("[SW] showNotification failed even without icon:", retryErr);
    }
  }
};
