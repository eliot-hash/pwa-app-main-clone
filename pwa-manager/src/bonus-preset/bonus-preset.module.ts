import { Module } from "@nestjs/common";
import { APP_INTERCEPTOR } from "@nestjs/core";
import { ClientsModule, Transport } from "@nestjs/microservices";
import { join } from "path";
import { PrismaModule } from "../../../pwa-prisma/src";
import { GrpcAuthModule } from "../../../pwa-shared/src/modules/auth/grpc-auth.module";
import { GrpcAuthInterceptor } from "../../../pwa-shared/src";
import { BonusPresetController } from "./bonus-preset.controller";
import { BonusPresetService } from "./bonus-preset.service";
import { BonusPresetRepository } from "./bonus-preset.repository";
import { RouterCacheInvalidator } from "../core/router-cache.invalidator";

const PROTO_DIR = process.env.PROTO_DIR || process.cwd();
const AUTH_PROTO_DIR = join(PROTO_DIR, "protos", "auth.proto");

@Module({
  imports: [
    GrpcAuthModule,
    PrismaModule,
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
    ]),
  ],
  controllers: [BonusPresetController],
  providers: [
    { provide: APP_INTERCEPTOR, useClass: GrpcAuthInterceptor },
    BonusPresetService,
    BonusPresetRepository,
    RouterCacheInvalidator,
  ],
  exports: [BonusPresetService],
})
export class BonusPresetModule {}
