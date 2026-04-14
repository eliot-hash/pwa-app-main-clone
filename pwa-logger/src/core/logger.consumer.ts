import { Controller, Logger } from "@nestjs/common";
import { MessagePattern, Payload } from "@nestjs/microservices";
import { CreateEventLogPayload, EVENT_LOG_TOPIC } from "../../../pwa-shared/src";
import { LoggerRepository } from "./logger.repository";

@Controller()
export class LoggerConsumer {
  private readonly logger = new Logger(LoggerConsumer.name);

  constructor(private readonly repo: LoggerRepository) {}

  @MessagePattern(EVENT_LOG_TOPIC)
  async handleEventLog(@Payload() data: CreateEventLogPayload): Promise<void> {
    await this.repo.createEventLog(data);
    this.logger.log(`[${EVENT_LOG_TOPIC}] processed eventType=${data.eventType} session=${data.sessionId}`);
  }
}
