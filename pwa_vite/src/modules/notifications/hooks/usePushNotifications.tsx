import { useState, useEffect, useCallback, useRef, useMemo } from "react";

import { getVapidPublicKey, registerSubscription } from "../api/push";

import { urlBase64ToUint8Array } from "../helpers/urlBase64ToUint8Array";
import { getPWAData } from "../../../helpers/getPWAData";

const usePushNotifications = () => {
  const [subscription, setSubscription] = useState<PushSubscription | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [showSoftPrompt, setShowSoftPrompt] = useState(false);

  const [permission, setPermission] = useState<NotificationPermission>(
    typeof window !== "undefined" ? Notification.permission : "default"
  );

  const [vapidKey, setVapidKey] = useState<string | null>(null);

  const isInitializing = useRef(false);
  const appId = getPWAData("domainId");

  const init = useCallback(async () => {
    if (isInitializing.current || vapidKey) return;

    if (!("serviceWorker" in navigator) || !("PushManager" in window)) {
      setLoading(false);

      return;
    }

    isInitializing.current = true;
    try {
      // 1. Fetch VAPID key from backend
      const key = await getVapidPublicKey(appId);
      setVapidKey(key);

      // 2. Check for existing subscription
      const registration = await navigator.serviceWorker.ready;
      const existingSubscription = await registration.pushManager.getSubscription();
      setSubscription(existingSubscription);
    } catch (err) {
      console.error("Initialization error:", err);
      setError("Failed to initialize push service");
    } finally {
      setLoading(false);
      isInitializing.current = false;
    }
  }, [appId, vapidKey]);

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

      // 2. Get VAPID key
      let currentVapidKey = vapidKey;

      if (!currentVapidKey) {
        currentVapidKey = await getVapidPublicKey(appId);
        setVapidKey(currentVapidKey);
      }

      // 2. Subscribe via Push Manager
      const registration = await navigator.serviceWorker.ready;
      const sub = await registration.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(currentVapidKey),
      });

      // 3. Register subscription on backend
      await registerSubscription(
        appId,
        sub,
        navigator.language,
        Intl.DateTimeFormat().resolvedOptions().timeZone
      );

      setSubscription(sub);
      console.log("Successfully subscribed to push notifications");
    } catch (error) {
      const message = error instanceof Error ? error.message : "Subscription failed";
      setError(message);
      console.error(error);
    } finally {
      setLoading(false);
    }
  }, [appId, vapidKey]);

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
      }
    } catch (error) {
      console.error("Unsubscribe failed:", error);
    } finally {
      setLoading(false);
    }
  }, [subscription]);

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
