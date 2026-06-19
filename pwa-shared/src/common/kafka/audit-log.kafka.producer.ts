import { Inject, Injectable, Logger, OnModuleInit } from "@nestjs/common";
import { ClientKafka } from "@nestjs/microservices";
import { lastValueFrom } from "rxjs";
import { AUDIT_LOG_TOPIC } from "../../types/kafka/topics";
import { AuditLogPayload } from "../../types/kafka/payload/audit-log.payload";

export const AUDIT_LOG_KAFKA_CLIENT = "AUDIT_LOG_KAFKA_CLIENT";

@Injectable()
export class AuditLogKafkaProducer implements OnModuleInit {
  private readonly log = new Logger(AuditLogKafkaProducer.name);

  constructor(
    @Inject(AUDIT_LOG_KAFKA_CLIENT)
    private readonly client: ClientKafka,
  ) {}

  async onModuleInit() {
    await this.client.connect();
  }

  async emit(payload: AuditLogPayload): Promise<void> {
    this.log.debug({
      tag: "audit-log:emit",
      topic: AUDIT_LOG_TOPIC,
      action: payload.action,
    });
    await lastValueFrom(this.client.emit(AUDIT_LOG_TOPIC, payload));
  }
}
