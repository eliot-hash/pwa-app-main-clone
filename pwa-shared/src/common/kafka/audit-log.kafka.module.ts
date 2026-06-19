import { DynamicModule, Module } from "@nestjs/common";
import { ClientsModule, Transport } from "@nestjs/microservices";
import {
  AUDIT_LOG_KAFKA_CLIENT,
  AuditLogKafkaProducer,
} from "./audit-log.kafka.producer";
import { AuditInterceptor } from "../interceptors/audit.interceptor";

/**
 * Provides the Kafka producer used to emit audit-log events plus the
 * AuditInterceptor that consumes @Audit() metadata. Each service imports this
 * via `AuditLogKafkaModule.register("<service-name>")`.
 */
@Module({})
export class AuditLogKafkaModule {
  static register(clientId: string): DynamicModule {
    return {
      module: AuditLogKafkaModule,
      global: true,
      imports: [
        ClientsModule.register([
          {
            name: AUDIT_LOG_KAFKA_CLIENT,
            transport: Transport.KAFKA,
            options: {
              client: {
                clientId,
                brokers: [process.env.KAFKA_BROKERS || "kafka:9092"],
              },
            },
          },
        ]),
      ],
      providers: [AuditLogKafkaProducer, AuditInterceptor],
      exports: [AuditLogKafkaProducer, AuditInterceptor],
    };
  }
}
