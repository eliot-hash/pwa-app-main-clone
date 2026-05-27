import { Injectable, Inject, Logger, OnModuleInit } from "@nestjs/common";
import { Cron, CronExpression } from "@nestjs/schedule";
import { ClientKafka } from "@nestjs/microservices";
import { lastValueFrom } from "rxjs";
import { PwaManagerRepository } from "./pwa-manager.repository";

@Injectable()
export class OutboxPollerWorker implements OnModuleInit {
  private readonly logger = new Logger(OutboxPollerWorker.name);
  private isProcessing = false;

  constructor(
    private readonly repo: PwaManagerRepository,
    @Inject("SAGA_KAFKA_CLIENT") private readonly kafkaClient: ClientKafka,
  ) {}

  async onModuleInit() {
    await this.kafkaClient.connect();
  }

  @Cron(CronExpression.EVERY_SECOND)
  async pollAndRelay() {
    // Guard against overlapping runs if a single tick takes > 1s
    if (this.isProcessing) return;
    this.isProcessing = true;

    try {
      const events = await this.repo.findUnprocessedOutboxEvents(50);
      if (!events.length) return;

      this.logger.debug(`Outbox: relaying ${events.length} event(s)`);

      for (const event of events) {
        try {
          await lastValueFrom(this.kafkaClient.emit(event.topic, event.payload));
          await this.repo.markOutboxEventProcessed(event.id);
        } catch (err: any) {
          // Leave processedAt=null → will be retried on next tick
          this.logger.error(
            `Outbox: failed to relay event ${event.id} (topic: ${event.topic}): ${err.message}`,
          );
        }
      }
    } finally {
      this.isProcessing = false;
    }
  }
}
