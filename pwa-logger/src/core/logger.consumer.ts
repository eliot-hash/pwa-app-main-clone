import { Controller, Logger } from "@nestjs/common";
import { MessagePattern, Payload } from "@nestjs/microservices";
import { CreateEventLogPayload } from "../../../pwa-shared/src/types/kafka/payload/event-log.payload";
import { EVENT_LOG_TOPIC } from "../../../pwa-shared/src/types/kafka/topics";
import { LoggerRepository } from "./logger.repository";
import { BillingInstallChargeKafkaProducer } from "../kafka/billing-install-charge.kafka.producer";

@Controller()
export class LoggerConsumer {
  private readonly logger = new Logger(LoggerConsumer.name);

  constructor(
    private readonly repo: LoggerRepository,
    private readonly billingProducer: BillingInstallChargeKafkaProducer,
  ) {}

  @MessagePattern(EVENT_LOG_TOPIC)
  async handleEventLog(@Payload() data: CreateEventLogPayload): Promise<void> {
    const { eventLogId, pwaAppId, teamId, orgId } =
      await this.repo.createEventLog(data);

    this.logger.log(
      `[${EVENT_LOG_TOPIC}] processed eventType=${data.eventType} session=${data.sessionId}`,
    );

    // Publish install charge for every Lead with a resolved PWA. Routing to the
    // team or organization balance is decided downstream by the presence of teamId,
    // so org-owned PWAs (without a team) are still billed to their organization.
    if (data.eventType === "Lead" && pwaAppId && orgId) {
      try {
        await this.billingProducer.emitInstallCharge({
          sessionId: data.sessionId,
          teamId,
          orgId,
          pwaAppId,
          leadEventLogId: eventLogId,
        });
        this.logger.log(
          `[billing.install.charge] emitted team=${teamId ?? "none"} organization=${orgId} lead=${eventLogId}`,
        );
      } catch (err) {
        this.logger.error(
          `[billing.install.charge] failed to emit organization=${orgId} lead=${eventLogId}`,
          err,
        );
      }
    }
  }
}
