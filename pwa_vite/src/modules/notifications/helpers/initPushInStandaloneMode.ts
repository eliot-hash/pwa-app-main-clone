import { checkIfStandalone } from "../../../helpers/checkIfStandalone";
import { getPWAData } from "../../../helpers/getPWAData";
import { urlBase64ToUint8Array } from "./urlBase64ToUint8Array";
import { registerSubscription } from "../api/push";

const runInit = async (): Promise<void> => {
  try {
    if (!("serviceWorker" in navigator) || !("PushManager" in window)) return;

    const vapidKey = getPWAData("vapidPublicKey");
    const pwaAppId = getPWAData("pwaAppId");

    if (!vapidKey || !pwaAppId) return;

    if (Notification.permission === "default") {
      const result = await Notification.requestPermission();

      if (result !== "granted") return;
    }

    if (Notification.permission !== "granted") return;

    const registration = await navigator.serviceWorker.ready;
    
    let subscription = await registration.pushManager.getSubscription();
    if (!subscription) {
      subscription = await registration.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(vapidKey),
      });
    }

    const subscriptionData = subscription.toJSON();

    await registerSubscription({
      pwaAppId,
      endpoint: subscriptionData.endpoint || "",
      p256dh: subscriptionData.keys?.p256dh || "",
      authKey: subscriptionData.keys?.auth || "",
      lang: navigator.language,
      timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
    });

    console.log("[Push] Subscription synced with server (standalone)");
  } catch (error) {
    console.error("[Push] Failed to sync subscription:", error);
  }
};

export const initPushInStandaloneMode = (): void => {
  if (checkIfStandalone()) {
    runInit();

    return;
  }

  const standalone = window.matchMedia("(display-mode: standalone)");

  const onStandaloneChange = (event: MediaQueryListEvent) => {
    if (event.matches) {
      standalone.removeEventListener("change", onStandaloneChange);
      runInit();
    }
  };

  standalone.addEventListener("change", onStandaloneChange);
};
