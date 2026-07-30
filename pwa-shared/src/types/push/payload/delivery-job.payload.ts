export interface PushSubscriptionRecord {
  subscriberId: string;
  endpoint: string;
  p256dh: string;
  authKey: string;
  lang?: string;
  geo?: string;
  pwaAppId: string;
  hasInstall: boolean;
  hasRegistration: boolean;
  hasDeposit: boolean;
  // Scenario set assigned to this subscriber via the PWA's push split; when set
  // it overrides the PWA's default pushConfig for scheduled pushes.
  assignedScenarioSetId?: string | null;
}

export interface ScenarioDeliveryPayload {
  subscriberId: string;
  pwaAppId: string;
  endpoint: string;
  p256dh: string;
  authKey: string;
  scenarioSetId?: string;
  slotId?: string;
  ruleId?: string;
  ruleVariantId?: string;
  triggerId?: string;
  triggerVariantId?: string;
  conditionType: string;
  title: string;
  body: string;
  lang: string;
  geo?: string;
  scheduledForUtc: string;
  deeplink?: string;
  sendLogId: string;
}

/** One fired event trigger; fanned out to matching subscribers after the delay. */
export interface PushEventJobPayload {
  pwaAppId: string;
  triggerId: string;
  conditionType: string;
}

export interface DispatchJobPayload {
  subscriber: PushSubscriptionRecord;
  scheduledForUtc: string;
  dayOfWeek: number;
  timeLocal: string;
}

