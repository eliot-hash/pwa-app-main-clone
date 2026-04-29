import { Module } from "@nestjs/common";
import { ClientsModule, Transport } from "@nestjs/microservices";
import { join } from "path";
import { ConfigModule } from "@nestjs/config";
import { PrismaModule } from "../../../pwa-prisma/src";
import { GrpcAuthModule } from "../../../pwa-shared/src";
import { AnalyticsController } from "./analytics.controller";
import { AnalyticsCoreService } from "./analytics.core.service";
import { AnalyticsRepository } from "./analytics.repository";

const PROTO_DIR = process.env.PROTO_DIR || process.cwd();

@Module({
  imports: [
    ConfigModule.forRoot(),
    PrismaModule,
    GrpcAuthModule,
    ClientsModule.register([
      {
        name: "AUTH_PACKAGE",
        transport: Transport.GRPC,
        options: {
          package: "auth.v1",
          protoPath: join(PROTO_DIR, "protos", "auth.proto"),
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
    ]),
  ],
  controllers: [AnalyticsController],
  providers: [AnalyticsCoreService, AnalyticsRepository],
})
export class AnalyticsModule {}
