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
      // Check for existing subscription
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

  const confirmSubscribe = useCallback(async () => {
    setLoading(true);
    setError(null);
    setShowSoftPrompt(false);

    try {
      // 1. Request permission IMMEDIATELY (must be triggered by user gesture)
      const result = await Notification.requestPermission();
      setPermission(result);

      if (result !== "granted") {
        throw new Error("Permission not granted");
      }

      // 2. Subscribe via Push Manager
      const registration = await navigator.serviceWorker.ready;
      const subscription = await registration.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(vapidKey),
      });

      // 3. Register subscription on backend
      await registerSubscription(
        pwaAppId,
        subscription,
        navigator.language,
        Intl.DateTimeFormat().resolvedOptions().timeZone
      );

      setSubscription(subscription);
      toast.success("Successfully subscribed to push notifications");
    } catch (error) {
      handleError(error, "Could not complete your subscription. Please try again");
    } finally {
      setLoading(false);
    }
  }, [pwaAppId, handleError, vapidKey]);

  const handleSubscribe = useCallback(() => {
    if (permission === "granted") {
      confirmSubscribe();
    } else {
      setShowSoftPrompt(true);
    }
  }, [permission, confirmSubscribe]);

  const handleUnsubscribe = useCallback(async () => {
    setLoading(true);

    try {
      if (subscription) {
        await subscription.unsubscribe();
        setSubscription(null);
        toast.success("Successfully unsubscribed");
      }
    } catch (error) {
      handleError(error, "We couldn't remove your subscription. Please try again later");
    } finally {
      setLoading(false);
    }
  }, [handleError, subscription]);

  const toggleSubscription = useCallback(async () => {
    if (subscription) {
      await handleUnsubscribe();
    } else {
      handleSubscribe();
    }
  }, [subscription, handleUnsubscribe, handleSubscribe]);

  return useMemo(() => {
    return {
      subscription,
      loading,
      error,
      showSoftPrompt,
      setShowSoftPrompt,
      confirmSubscribe,
      subscribe: handleSubscribe,
      unsubscribe: handleUnsubscribe,
      toggleSubscription,
      permission,
    };
  }, [
    subscription,
    loading,
    error,
    showSoftPrompt,
    confirmSubscribe,
    handleSubscribe,
    handleUnsubscribe,
    toggleSubscription,
    permission,
  ]);
};

export default usePushNotifications;
