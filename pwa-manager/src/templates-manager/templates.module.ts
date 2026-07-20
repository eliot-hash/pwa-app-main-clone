import { Module, forwardRef } from "@nestjs/common";
import { APP_INTERCEPTOR } from "@nestjs/core";
import { ClientsModule, Transport } from "@nestjs/microservices";
import { join } from "path";
import { PrismaModule } from "../../../pwa-prisma/src";
import { GrpcAuthModule } from "../../../pwa-shared/src/modules/auth/grpc-auth.module";
import { GrpcAuthInterceptor } from "../../../pwa-shared/src";
import { TemplatesController } from "./templates.controller";
import { TemplatesCoreService } from "./templates.core.service";
import { TemplatesRepository } from "./templates.repository";
import { PwaManagerModule } from "../core/pwa-manager.module";

const PROTO_DIR = process.env.PROTO_DIR || process.cwd();
const AUTH_PROTO_DIR = join(PROTO_DIR, "protos", "auth.proto");

@Module({
  imports: [
    GrpcAuthModule,
    PrismaModule,
    forwardRef(() => PwaManagerModule),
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
  controllers: [TemplatesController],
  providers: [
    { provide: APP_INTERCEPTOR, useClass: GrpcAuthInterceptor },
    TemplatesCoreService,
    TemplatesRepository,
  ],
  exports: [TemplatesCoreService],
})
export class TemplatesModule {}
