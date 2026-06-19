import { SetMetadata } from "@nestjs/common";

export const AUDIT_META = "AUDIT_META";

export interface AuditMeta {
  /** Action name stored in the audit log, e.g. "team.create". */
  action: string;
  /** Logical entity type, e.g. "Team". */
  entityType?: string;
  /**
   * Where to read the affected entity id from:
   * - "result" (default): from the handler's returned object (`id` field)
   * - "arg": from the request payload (`id` field)
   */
  entityIdFrom?: "result" | "arg";
}

/**
 * Marks a gRPC handler as auditable. The shared AuditInterceptor reads this
 * metadata and emits an audit-log event to Kafka after the handler completes.
 */
export const Audit = (meta: AuditMeta) => SetMetadata(AUDIT_META, meta);
