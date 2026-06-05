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
    const { eventLogId, pwaAppId, teamId } = await this.repo.createEventLog(data);

    this.logger.log(
      `[${EVENT_LOG_TOPIC}] processed eventType=${data.eventType} session=${data.sessionId}`,
    );

    // Publish install charge for Lead events when team context is available
    if (data.eventType === "Lead" && teamId && pwaAppId) {
      try {
        await this.billingProducer.emitInstallCharge({
          sessionId: data.sessionId,
          teamId,
          pwaAppId,
          leadEventLogId: eventLogId,
        });
        this.logger.log(
          `[billing.install.charge] emitted team=${teamId} lead=${eventLogId}`,
        );
      } catch (err) {
        this.logger.error(
          `[billing.install.charge] failed to emit team=${teamId} lead=${eventLogId}`,
          err,
        );
      }
    }
  }
}
