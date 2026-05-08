export interface PushSubscriptionRecord {
  subscriberId: string;
  sessionId: string;
  endpoint: string;
  p256dh: string;
  authKey: string;
  lang?: string;
  geo?: string;
  pwaAppId: string;
  hasInstall: boolean;
  hasRegistration: boolean;
  hasDeposit: boolean;
}

export interface ScenarioDeliveryPayload {
  subscriberId: string;
  sessionId: string;
  pwaAppId: string;
  endpoint: string;
  p256dh: string;
  authKey: string;
  scenarioSetId: string;
  slotId: string;
  ruleId: string;
  conditionType: string;
  title: string;
  body: string;
  lang: string;
  geo?: string;
  scheduledForUtc: string;
  deeplink?: string;
}

export interface DispatchJobPayload {
  subscriber: PushSubscriptionRecord;
  scheduledForUtc: string;
  dayOfWeek: number;
  timeLocal: string;
}

