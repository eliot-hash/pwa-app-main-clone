export interface BillingInstallChargePayload {
  sessionId: string;
  teamId: string;
  pwaAppId: string;
  leadEventLogId: string; // idempotency key
}
