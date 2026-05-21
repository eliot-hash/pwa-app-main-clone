import { Module } from "@nestjs/common";
import { ClientsModule, Transport } from "@nestjs/microservices";
import { BillingInstallChargeKafkaProducer } from "./billing-install-charge.kafka.producer";

@Module({
  imports: [
    ClientsModule.register([
      {
        name: "BILLING_KAFKA_CLIENT",
        transport: Transport.KAFKA,
        options: {
          client: {
            clientId: "pwa-logger-billing",
            brokers: [process.env.KAFKA_BROKERS || "kafka:9092"],
          },
        },
      },
    ]),
  ],
  providers: [BillingInstallChargeKafkaProducer],
  exports: [BillingInstallChargeKafkaProducer],
})
export class BillingInstallChargeKafkaModule {}
