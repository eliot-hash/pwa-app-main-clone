import { Inject, Injectable, Logger, OnModuleInit } from "@nestjs/common";
import { ClientKafka } from "@nestjs/microservices";
import { lastValueFrom } from "rxjs";
import { CreateEventLogPayload, EVENT_LOG_TOPIC } from "../../../pwa-shared/src";

@Injectable()
export class EventLogKafkaProducer implements OnModuleInit {
  private readonly log = new Logger(EventLogKafkaProducer.name);

  constructor(
    @Inject("EVENT_LOG_KAFKA_CLIENT")
    private readonly client: ClientKafka,
  ) {}

  async onModuleInit() {
    await this.client.connect();
  }

  async createLog(data: CreateEventLogPayload): Promise<void> {
    this.log.debug({ tag: "event-log:emit", topic: EVENT_LOG_TOPIC, data });
    await lastValueFrom(this.client.emit(EVENT_LOG_TOPIC, data));
  }
}
