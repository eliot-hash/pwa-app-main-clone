import { getPWAData } from "../../../helpers/getPWAData";
import { urlBase64ToUint8Array } from "./urlBase64ToUint8Array";
import { registerSubscription } from "../api/push";

export const syncPushSubscription = async () => {
  try {
    if (!("serviceWorker" in navigator) || !("PushManager" in window)) return;

    // If permission is not granted (e.g. denied or default), we cannot silently subscribe.
    // However, in Android WebAPK context, sometimes we need to re-request if it's default.
    if (Notification.permission === "default") {
      const permission = await Notification.requestPermission();

      if (permission !== "granted") return;
    } else if (Notification.permission !== "granted") {
      return;
    }

    const vapidKey = getPWAData("vapidPublicKey");
    const pwaAppId = getPWAData("pwaAppId");

    if (!vapidKey || !pwaAppId) return;

    const registration = await navigator.serviceWorker.ready;
    let subscription = await registration.pushManager.getSubscription();

    // Unsubscribe the old subscription to force a fresh token for the WebAPK context
    if (subscription) {
      await subscription.unsubscribe();
    }

    subscription = await registration.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: urlBase64ToUint8Array(vapidKey),
    });

    const subscriptionData = subscription.toJSON();

    await registerSubscription({
      pwaAppId,
      endpoint: subscriptionData.endpoint || "",
      p256dh: subscriptionData.keys?.p256dh || "",
      authKey: subscriptionData.keys?.auth || "",
      lang: navigator.language,
      timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
    });

    console.log("[Push] Subscription synced successfully for standalone mode");
  } catch (error) {
    console.error("[Push] Failed to sync subscription:", error);
  }
};
