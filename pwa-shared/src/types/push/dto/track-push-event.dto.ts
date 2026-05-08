export class TrackPushEventDto {
  sendLogId!: string;
  eventType!: 'opened' | 'clicked' | 'converted';
}

export class UpdateSubscriberStateDto {
  sessionId!: string;
  pwaAppId!: string;
  hasInstall?: boolean;
  hasRegistration?: boolean;
  hasDeposit?: boolean;
}
