import { Controller, Logger } from "@nestjs/common";
import { MessagePattern, Payload } from "@nestjs/microservices";
import { AuditLogPayload } from "../../../pwa-shared/src/types/kafka/payload/audit-log.payload";
import { AUDIT_LOG_TOPIC } from "../../../pwa-shared/src/types/kafka/topics";
import { LoggerRepository } from "./logger.repository";

@Controller()
export class AuditLogConsumer {
  private readonly logger = new Logger(AuditLogConsumer.name);

  constructor(private readonly repo: LoggerRepository) {}

  @MessagePattern(AUDIT_LOG_TOPIC)
  async handleAuditLog(@Payload() data: AuditLogPayload): Promise<void> {
    await this.repo.createAuditLog(data);
    this.logger.log(
      `[${AUDIT_LOG_TOPIC}] processed action=${data.action} user=${data.userId ?? "-"} status=${data.status}`,
    );
  }
}
