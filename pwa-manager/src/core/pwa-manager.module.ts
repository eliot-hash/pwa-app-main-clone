import { Module } from "@nestjs/common";
import { ScheduleModule } from "@nestjs/schedule";
import { PwaManagerController } from "./pwa-manager.controller";
import { PwaManagerCoreService } from "./pwa-manager.core.service";
import { PrismaModule } from "../../../pwa-prisma/src";
import { PwaManagerRepository } from "./pwa-manager.repository";
import { APP_INTERCEPTOR } from "@nestjs/core";
import { GrpcAuthInterceptor } from "../../../pwa-shared/src";
import { GrpcAuthModule } from "../../../pwa-shared/src/modules/auth/grpc-auth.module";
import { PixelTokenModule } from "../pixel-token-manager/pixel-token.module";
import { ClientsModule, Transport } from "@nestjs/microservices";
import { join } from "path";
import { IsDomainExists } from "../common/pipes/is-domain-exists.pipe";
import { PwaSagaOrchestrator } from './pwa-saga.orchestrator';
import { PwaSagaConsumer } from './pwa-saga.consumer';
import { OutboxPollerWorker } from './outbox-poller.worker';
import { WorkingObjectSharingInterceptor } from "../../../pwa-shared/src/common/interceptors/working-object-sharing.interceptor";
import { CrudRulesEnrichmentInterceptor } from "../../../pwa-shared/src/common/interceptors/crud-rules-enrichment.interceptor";
import { SHARABLE_REPO_TOKEN } from "../../../pwa-shared/src/common/abstracts/sharable-entity.repository";

const PROTO_DIR = process.env.PROTO_DIR || process.cwd();
const AUTH_PROTO_DIR = join(PROTO_DIR, "protos", "auth.proto");

@Module({
  imports: [
    PrismaModule,
    GrpcAuthModule,
    PixelTokenModule,
    ScheduleModule.forRoot(),
    ClientsModule.register([
      {
        name: "AUTH_PACKAGE",
        transport: Transport.GRPC,
        options: {
          package: "auth.v1",
          protoPath: AUTH_PROTO_DIR,
          url: process.env.AUTH_SERVICE_GRPC_URL || "localhost:50051",
          loader: {
            includeDirs: [join(PROTO_DIR, "protos")],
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
                clientId: 'pwa-manager',
                brokers: [process.env.KAFKA_BROKERS || 'kafka:9092'],
            },
            consumer: {
                groupId: 'pwa-manager-saga-group',
            },
        },
      },
    ]),
  ],
  controllers: [PwaManagerController, PwaSagaConsumer],
  providers: [
    { provide: APP_INTERCEPTOR, useClass: GrpcAuthInterceptor },
    PwaManagerCoreService,
    PwaManagerRepository,
    { provide: SHARABLE_REPO_TOKEN, useExisting: PwaManagerRepository },
    IsDomainExists,
    PwaSagaOrchestrator,
    OutboxPollerWorker,
    WorkingObjectSharingInterceptor,
    CrudRulesEnrichmentInterceptor,
  ],
  exports: [PwaSagaOrchestrator],
})
export class PwaManagerModule {}
