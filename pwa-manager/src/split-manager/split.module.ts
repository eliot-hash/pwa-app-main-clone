import { Module } from "@nestjs/common";
import { APP_INTERCEPTOR } from "@nestjs/core";
import { ClientsModule, Transport } from "@nestjs/microservices";
import { join } from "path";
import { PrismaModule } from "../../../pwa-prisma/src";
import { GrpcAuthModule } from "../../../pwa-shared/src/modules/auth/grpc-auth.module";
import { GrpcAuthInterceptor } from "../../../pwa-shared/src";
import { RouterCacheInvalidator } from "../core/router-cache.invalidator";
import { SplitController } from "./split.controller";
import { SplitCoreService } from "./split.core.service";
import { SplitRepository } from "./split.repository";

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
  controllers: [SplitController],
  providers: [
    { provide: APP_INTERCEPTOR, useClass: GrpcAuthInterceptor },
    SplitCoreService,
    SplitRepository,
    // Provided locally rather than imported from PwaManagerModule: it is a
    // self-contained Redis client with no injected dependencies, and pulling
    // in the whole PWA module here would be circular.
    RouterCacheInvalidator,
  ],
  exports: [SplitCoreService],
})
export class SplitModule {}
