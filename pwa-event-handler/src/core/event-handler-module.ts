import { Module } from "@nestjs/common";
import { PrismaModule } from "../../../pwa-prisma/src";
import { EventHandlerGrpcController } from "./event-handler.grpc.controller";
import { EventHandlerCoreService } from "./event-handler.core.service";
import { EventHandlerRepository } from "./event-handler.repository";
import { APP_INTERCEPTOR } from "@nestjs/core";
import { GrpcClientMetaInterceptor } from "../common/interceptors/grpc-client-meta.interceptor";
import { EventLogKafkaModule } from "../kafka/event-log.kafka.module";
import { MonitoringModule } from "../../../pwa-shared/src/modules/monitoring/monitoring.module";
import { ClientsModule, Transport } from "@nestjs/microservices";
import { join } from "path";
import {
  makeCounterProvider,
  makeHistogramProvider,
} from "@willsoto/nestjs-prometheus";

const PROTOS_DIR = join(process.env.PROTO_DIR || process.cwd(), "protos");

@Module({
  imports: [
    PrismaModule,
    EventLogKafkaModule,
    MonitoringModule,
    ClientsModule.register([
      {
        name: "PUSH_SERVICE",
        transport: Transport.GRPC,
        options: {
          package: "push.v1",
          protoPath: join(PROTOS_DIR, "push.proto"),
          url: process.env.PUSH_SERVICE_GRPC_URL || "push-service:50054",
          loader: {
            includeDirs: [PROTOS_DIR],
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
  controllers: [EventHandlerGrpcController],
  providers: [
    EventHandlerCoreService,
    EventHandlerRepository,
    { provide: APP_INTERCEPTOR, useClass: GrpcClientMetaInterceptor },
    makeCounterProvider({
      name: "fb_capi_events_total",
      help: "Total number of Facebook CAPI events processed",
      labelNames: ["event", "status"],
    }),

    makeHistogramProvider({
      name: "fb_capi_duration_seconds",
      help: "Duration of Facebook CAPI HTTP requests",
      labelNames: ["event", "http_status"],
      buckets: [0.1, 0.5, 1, 2, 5, 10],
    }),
  ],
})
export class EventHandlerModule {}
