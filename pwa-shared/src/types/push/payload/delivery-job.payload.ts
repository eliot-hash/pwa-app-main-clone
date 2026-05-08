export interface PushSubscriptionKeys {
  p256dh: string
  auth: string
}

export interface PushSubscriptionRecord {
  endpoint: string
  keys: PushSubscriptionKeys
}

export interface PushNotificationContent {
  title: string
  body: string
  deeplink?: string
}

export interface DeliveryJobPayload {
  campaignId: string
  pwaAppId: string
  subscriptions: PushSubscriptionRecord[]
  userIds: string[]
  dailyFrequencyLimit?: number
  content: PushNotificationContent
}
