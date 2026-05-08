export class RegisterSubscriberDto {
  sessionId!: string;
  pwaAppId!: string;
  endpoint!: string;
  p256dh!: string;
  authKey!: string;
  geo?: string;
  lang?: string;
  timezone?: string;
}
