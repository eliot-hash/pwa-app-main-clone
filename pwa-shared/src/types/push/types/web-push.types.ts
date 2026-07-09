export interface WebPushSubscription {
  endpoint: string;
  keys: { p256dh: string; auth: string };
}

export interface WebPushPayload {
  title: string;
  body: string;
  icon?: string;
  deeplink?: string;
  sendLogId?: string;
}

export interface WebPushSendResult {
  successCount: number;
  failureCount: number;
  unsubscribedCount: number;
}
