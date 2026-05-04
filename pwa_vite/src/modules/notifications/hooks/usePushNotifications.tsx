import { useState, useCallback } from 'react';
import { requestNotificationPermission } from '../helpers/permission';
import { saveTokenToLocalStorage, getTokenFromLocalStorage, removeTokenFromLocalStorage } from '../helpers/storage';
import { subscribeToPush, sendSubscriptionToServer, unsubscribeFromPush } from '../api';

interface PushNotificationState {
  loading: boolean;
  token: string | null;
  error: string | null;
}

const usePushNotifications = () => {
  const [state, setState] = useState<PushNotificationState>({
    loading: false,
    token: getTokenFromLocalStorage(),
    error: null,
  });

  const setError = (message: string) =>
    setState({ loading: false, token: null, error: message });

  const requestPermission = useCallback(async () => {
    setState({ loading: true, token: null, error: null });
    try {
      const permission = await requestNotificationPermission();
      if (permission !== 'granted') {
        setError('Notification permission not granted');
        return;
      }

      const subscription = await subscribeToPush();
      await sendSubscriptionToServer(subscription);

      const endpoint = subscription.endpoint;
      saveTokenToLocalStorage(endpoint);
      setState({ loading: false, token: endpoint, error: null });
    } catch (error) {
      setError(error instanceof Error ? error.message : 'Unexpected error');
    }
  }, []);

  const getToken = useCallback(() => {
    const token = getTokenFromLocalStorage();
    setState((prev) => ({ ...prev, token }));
  }, []);

  const removeToken = useCallback(async () => {
    setState((prev) => ({ ...prev, loading: true, error: null }));
    try {
      await unsubscribeFromPush();
      removeTokenFromLocalStorage();
      setState({ loading: false, token: null, error: null });
    } catch (error) {
      setError(error instanceof Error ? error.message : 'Unexpected error');
    }
  }, []);

  const toggleSubscription = useCallback(async () => {
    const existing = getTokenFromLocalStorage();
    if (existing) {
      await removeToken();
    } else {
      await requestPermission();
    }
  }, [removeToken, requestPermission]);

  return { state, requestPermission, getToken, removeToken, toggleSubscription };
};

export default usePushNotifications;
