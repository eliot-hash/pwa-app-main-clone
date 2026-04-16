import { Module } from "@nestjs/common";
import { ClientsModule, Transport } from "@nestjs/microservices";
import { EventLogKafkaProducer } from "./event-log.kafka.producer";

@Module({
  imports: [
    ClientsModule.register([
      {
        name: "EVENT_LOG_KAFKA_CLIENT",
        transport: Transport.KAFKA,
        options: {
          client: {
            clientId: "event-handler",
            brokers: [process.env.KAFKA_BROKERS || "kafka:9092"],
          },
        },
      },
    ]),
  ],
  providers: [EventLogKafkaProducer],
  exports: [EventLogKafkaProducer],
})
export class EventLogKafkaModule {}
