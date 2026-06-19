import { Module } from "@nestjs/common";
import { ConfigModule } from "@nestjs/config";
import { DomainManagerService } from "./domain-manager.service";
import { DomainManagerRepository } from "./domain-manager.repository";
import { DomainManagerGrpcController } from "./domain-manager.grpc.controller";
import { PrismaModule } from "../../../pwa-prisma/src";
import { NamecheapService } from "./namecheap.service";
import { CloudflareService } from "./cloudflare.service";
import { join } from "path";
import { ClientsModule, Transport } from "@nestjs/microservices";
import { APP_INTERCEPTOR, Reflector } from "@nestjs/core";
import { ScheduleModule } from "@nestjs/schedule";
import {
  GrpcAuthInterceptor,
  AuditInterceptor,
  AuditLogKafkaModule,
} from "../../../pwa-shared/src";
import { DomainActivationWorker } from "./domain-activation.worker";
import { DomainExpiryCheckerWorker } from "./domain-expiry-checker.worker";
import { DomainAutoRenewWorker } from "./domain-auto-renew.worker";
import { DomainSagaConsumer } from "./domain-saga.consumer";
import { BillingGrpcClient } from "./billing.grpc.client";

const AUTH_PROTO_DIR = join(process.env.PROTO_DIR || process.cwd(), "protos");

@Module({
  imports: [
    PrismaModule,
    ConfigModule.forRoot({ isGlobal: true }),
    AuditLogKafkaModule.register("domain-manager"),
    ScheduleModule.forRoot(),
    ClientsModule.register([
      {
        name: "AUTH_PACKAGE",
        transport: Transport.GRPC,
        options: {
          package: "auth.v1",
          protoPath: join(AUTH_PROTO_DIR, "auth.proto"),
          url: process.env.AUTH_SERVICE_GRPC_URL || "localhost:50051",
          loader: {
            includeDirs: [AUTH_PROTO_DIR],
            keepCase: false,
            longs: String,
            enums: String,
            defaults: true,
            oneofs: true,
          },
        },
      },
      {
        name: 'SAGA_KAFKA_CLIENT',
        transport: Transport.KAFKA,
        options: {
          client: {
            clientId: 'domain-manager',
            brokers: [process.env.KAFKA_BROKERS || 'kafka:9092'],
          },
          consumer: {
            groupId: 'domain-manager-saga-group',
          },
        },
      },
      {
        name: "BILLING_GRPC_CLIENT",
        transport: Transport.GRPC,
        options: {
          package: "billing.v1",
          protoPath: join(AUTH_PROTO_DIR, "billing.proto"),
          url: process.env.BILLING_SERVICE_GRPC_URL || "localhost:50061",
          loader: {
            includeDirs: [AUTH_PROTO_DIR],
            keepCase: false,
            longs: String,
            enums: String,
            defaults: true,
            oneofs: true,
          },
        },
      },
    ]),
  ],
  controllers: [DomainManagerGrpcController, DomainSagaConsumer],
  providers: [
    { provide: APP_INTERCEPTOR, useClass: GrpcAuthInterceptor },
    { provide: APP_INTERCEPTOR, useClass: AuditInterceptor },
    Reflector,
    DomainManagerService,
    DomainManagerRepository,
    NamecheapService,
    CloudflareService,
    DomainActivationWorker,
    DomainExpiryCheckerWorker,
    DomainAutoRenewWorker,
    BillingGrpcClient,
  ],
  exports: [DomainManagerService],
})
export class DomainManagerModule {}
