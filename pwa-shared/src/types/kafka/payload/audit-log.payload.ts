export type AuditStatus = "success" | "error";

export interface AuditLogPayload {
  userId?: string | null;
  action: string; // e.g. "team.create"
  entityType?: string | null; // e.g. "Team"
  entityId?: string | null;
  scope?: string | null; // SYSTEM | CAMPAIGN | TEAM
  contextId?: string | null;
  status: AuditStatus;
  ip?: string | null;
  userAgent?: string | null;
  requestId?: string | null;
  metadata?: Record<string, unknown> | null;
  errorMessage?: string | null;
}
