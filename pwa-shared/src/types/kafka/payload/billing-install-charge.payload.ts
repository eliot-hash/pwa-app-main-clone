export interface BillingInstallChargePayload {
  sessionId: string;
  teamId: string | null; // null when the PWA is not bound to a team (org-owned)
  orgId: string;
  pwaAppId: string;
  leadEventLogId: string; // idempotency key
}
