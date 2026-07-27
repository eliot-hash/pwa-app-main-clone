import { Module } from "@nestjs/common";
import { APP_INTERCEPTOR } from "@nestjs/core";
import { ConfigModule } from "@nestjs/config";
import { CloakController } from "./cloak.controller";
import { CloakService } from "./cloak.service";
import { CloakRepository } from "./cloak.repository";
import { CloakConfigController } from "./cloak-config.controller";
import { CloakConfigService } from "./cloak-config.service";
import { CloakConfigRepository } from "./cloak-config.repository";
import { PrismaModule } from "@pwa/prisma";
import { GrpcAuthModule, AuditInterceptor, AuditLogKafkaModule } from "@pwa/shared";
import { ClientsModule, Transport } from "@nestjs/microservices";
import { join, isAbsolute } from "path";
import { ValidationModule } from "../validation/validation.module";

const BASE_DIR = process.env.PROTO_DIR || process.cwd();
const AUTH_PROTO_DIR = join(BASE_DIR, "protos", "auth.proto");
const INCLUDE_DIR = join(BASE_DIR, "protos");

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    PrismaModule,
    GrpcAuthModule,
    AuditLogKafkaModule.register("pwa-cloak-service"),
    ValidationModule,
    ClientsModule.register([
      {
        name: "AUTH_PACKAGE",
        transport: Transport.GRPC,
        options: {
          package: "auth.v1",
          protoPath: AUTH_PROTO_DIR,
          url: process.env.AUTH_SERVICE_GRPC_URL || "localhost:50051",
          loader: {
            includeDirs: [INCLUDE_DIR],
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
  controllers: [CloakController, CloakConfigController],
  providers: [
    CloakService,
    CloakRepository,
    CloakConfigService,
    CloakConfigRepository,
    { provide: APP_INTERCEPTOR, useClass: AuditInterceptor },
  ],
  exports: [CloakService],
})
export class CloakModule {}
