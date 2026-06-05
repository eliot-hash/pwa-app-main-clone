import { Injectable, Logger } from "@nestjs/common";
import { Prisma, PrismaService } from "../../../pwa-prisma/src";

export interface AuditLogParams {
  userId?: string;
  teamId?: string;
  action: string;
  entityType?: string;
  entityId?: string;
  oldValue?: Record<string, unknown>;
  newValue?: Record<string, unknown>;
  ip?: string;
  userAgent?: string;
}

@Injectable()
export class AuditService {
  private readonly logger = new Logger(AuditService.name);

  constructor(private readonly prisma: PrismaService) {}

  log = async (params: AuditLogParams): Promise<void> => {
    try {
      await this.prisma.billingAuditLog.create({
        data: {
          userId: params.userId ?? null,
          teamId: params.teamId ?? null,
          action: params.action,
          entityType: params.entityType ?? null,
          entityId: params.entityId ?? null,
          oldValue:
            params.oldValue !== undefined
              ? (params.oldValue as Prisma.InputJsonValue)
              : Prisma.JsonNull,
          newValue:
            params.newValue !== undefined
              ? (params.newValue as Prisma.InputJsonValue)
              : Prisma.JsonNull,
          ip: params.ip ?? null,
          userAgent: params.userAgent ?? null,
        },
      });
    } catch (e) {
      // Audit log failure must never break the main flow
      this.logger.error("audit.log.error", e);
    }
  };
}
