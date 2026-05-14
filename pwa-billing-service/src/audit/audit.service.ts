import { Injectable } from "@nestjs/common";
import { PrismaService } from "../../../pwa-prisma/src";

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
  constructor(private readonly prisma: PrismaService) {}

  log = async (_params: AuditLogParams): Promise<void> => {
    // stub — full implementation in Task 7
  };
}
