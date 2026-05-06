import { useState, useEffect, useCallback, useRef, useMemo } from "react";
import { toast } from "react-toastify";

import { registerSubscription } from "../api/push";

import { getPWAData } from "../../../helpers/getPWAData";
import { urlBase64ToUint8Array } from "../helpers/urlBase64ToUint8Array";

const usePushNotifications = () => {
  const [subscription, setSubscription] = useState<PushSubscription | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [showSoftPrompt, setShowSoftPrompt] = useState(false);

  const [permission, setPermission] = useState<NotificationPermission>(
    typeof window !== "undefined" ? Notification.permission : "default"
  );

  const isInitializing = useRef(false);

  const pwaAppId = getPWAData("pwaAppId");
  const vapidKey = getPWAData("vapidPublicKey");

  const handleError = useCallback((error: unknown, userMessage: string) => {
    const technicalMessage = error instanceof Error ? error.message : String(error);
    setError(technicalMessage);

    let displayMessage = userMessage;
    if (technicalMessage.includes("Permission not granted")) {
      displayMessage = "Please enable notifications in your browser settings to receive updates";
    }

    toast.error(displayMessage);
    console.error(`[Push Error]: ${userMessage}`, error);
  }, []);

  const init = useCallback(async () => {
    if (isInitializing.current) return;

    if (!("serviceWorker" in navigator) || !("PushManager" in window)) {
      setLoading(false);
      return;
    }

    isInitializing.current = true;
    try {
      const registration = await navigator.serviceWorker.ready;
      const existingSubscription = await registration.pushManager.getSubscription();
      setSubscription(existingSubscription);
    } catch (error) {
      handleError(error, "Unable to initialize the notification service");
    } finally {
      setLoading(false);
      isInitializing.current = false;
    }
  }, [handleError]);

  useEffect(() => {
    init();
  }, [init]);

  const requestNotificationPermission = useCallback(async () => {
    const result = await Notification.requestPermission();
    setPermission(result);

    if (result !== "granted") {
      throw new Error("Permission not granted");
    }

    return result;
  }, []);

  const createPushSubscription = useCallback(async () => {
    const registration = await navigator.serviceWorker.ready;

    return registration.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: urlBase64ToUint8Array(vapidKey),
    });
  }, [vapidKey]);

  const postSubscription = useCallback(
    async (subscription: PushSubscription) => {
      const subscriptionData = subscription.toJSON();

      try {
        await registerSubscription({
          pwaAppId,
          endpoint: subscriptionData.endpoint || "",
          p256dh: subscriptionData.keys?.p256dh || "",
          authKey: subscriptionData.keys?.auth || "",
          lang: navigator.language,
          timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
        });
      } catch (error) {
        await subscription.unsubscribe();
        throw error;
      }
    },

    [pwaAppId]
  );

  const confirmSubscribe = useCallback(async () => {
    setLoading(true);
    setError(null);
    setShowSoftPrompt(false);

    try {
      await requestNotificationPermission();
      const subscription = await createPushSubscription();

      await postSubscription(subscription);
      setSubscription(subscription);
      toast.success("Successfully subscribed to push notifications");
    } catch (error) {
      handleError(error, "Could not complete your subscription. Please try again");
    } finally {
      setLoading(false);
    }
  }, [requestNotificationPermission, createPushSubscription, postSubscription, handleError]);

  const handleSubscribe = useCallback(() => {
    if (permission === "granted") {
      confirmSubscribe();
    } else {
      setShowSoftPrompt(true);
    }
  }, [permission, confirmSubscribe]);

  // const handleUnsubscribe = useCallback(async () => {
  //   if (!subscription) return;

  //   setLoading(true);

  //   try {
  //     const endpoint = subscription.endpoint;
  //     await subscription.unsubscribe();

  //     try {
  //       await unregisterSubscription({ pwaAppId, endpoint });
  //     } catch (backendError) {
  //       console.warn("[Push]: Failed to unregister subscription on backend", backendError);
  //     }

  //     setSubscription(null);
  //     toast.success("Successfully unsubscribed");
  //   } catch (error) {
  //     handleError(error, "We couldn't remove your subscription. Please try again later");
  //   } finally {
  //     setLoading(false);
  //   }
  // }, [subscription, pwaAppId, handleError]);

  const toggleSubscription = useCallback(async () => {
    if (subscription) {
      // await handleUnsubscribe();
      return;
    } else {
      handleSubscribe();
    }
  }, [
    subscription,
    // handleUnsubscribe,
    handleSubscribe,
  ]);

  return useMemo(
    () => ({
      subscription,
      loading,
      error,
      showSoftPrompt,
      setShowSoftPrompt,
      confirmSubscribe,
      handleSubscribe,
      // handleUnsubscribe,
      toggleSubscription,
      permission,
    }),
    [
      subscription,
      loading,
      error,
      showSoftPrompt,
      confirmSubscribe,
      handleSubscribe,
      // handleUnsubscribe,
      toggleSubscription,
      permission,
    ]
  );
};

export default usePushNotifications;
