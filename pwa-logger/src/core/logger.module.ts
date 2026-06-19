import { Module } from "@nestjs/common";
import { LoggerConsumer } from "./logger.consumer";
import { AuditLogConsumer } from "./audit-log.consumer";
import { LoggerRepository } from "./logger.repository";
import { PrismaModule } from "../../../pwa-prisma/src";
import { BillingInstallChargeKafkaModule } from "../kafka/billing-install-charge.kafka.module";

@Module({
  imports: [PrismaModule, BillingInstallChargeKafkaModule],
  controllers: [LoggerConsumer, AuditLogConsumer],
  providers: [LoggerRepository],
})
export class LoggerModule {}
