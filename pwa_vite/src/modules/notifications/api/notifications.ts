import { getPWAData } from '../../../helpers/getPWAData';

function urlBase64ToUint8Array(base64String: string): Uint8Array {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const rawData = atob(base64);
  return Uint8Array.from([...rawData].map((c) => c.charCodeAt(0)));
}

export const subscribeToPush = async (): Promise<PushSubscription> => {
  const vapidPublicKey = getPWAData('vapidPublicKey');
  if (!vapidPublicKey) throw new Error('VAPID public key not configured');

  const registration = await navigator.serviceWorker.ready;
  const existing = await registration.pushManager.getSubscription();
  if (existing) return existing;

  return registration.pushManager.subscribe({
    userVisibleOnly: true,
    applicationServerKey: urlBase64ToUint8Array(vapidPublicKey).buffer as ArrayBuffer,
  });
};

export const sendSubscriptionToServer = async (subscription: PushSubscription): Promise<void> => {
  const pwaAppId = getPWAData('pwaAppId');
  const pushApiUrl = getPWAData('pushApiUrl') || '';
  if (!pwaAppId) throw new Error('pwaAppId not configured');

  const { endpoint, keys } = subscription.toJSON() as {
    endpoint: string;
    keys: { p256dh: string; auth: string };
  };

  const lang = navigator.language?.split('-')[0] || 'en';
  const timezone = Intl.DateTimeFormat().resolvedOptions().timeZone;

  await fetch(`${pushApiUrl}/push-campaigns/subscribe/${pwaAppId}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ endpoint, p256dh: keys.p256dh, authKey: keys.auth, lang, timezone }),
  });
};

export const unsubscribeFromPush = async (): Promise<void> => {
  const registration = await navigator.serviceWorker.ready;
  const subscription = await registration.pushManager.getSubscription();
  if (subscription) await subscription.unsubscribe();
};
