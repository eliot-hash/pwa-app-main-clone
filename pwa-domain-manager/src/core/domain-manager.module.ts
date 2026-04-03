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
import { GrpcAuthInterceptor } from "../../../pwa-shared/src";

const AUTH_PROTO_DIR = join(process.env.PROTO_DIR || process.cwd(), "protos");
@Module({
  imports: [
    PrismaModule,
    ConfigModule.forRoot({ isGlobal: true }),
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
    ]),
  ],
  controllers: [DomainManagerGrpcController],
  providers: [
    { provide: APP_INTERCEPTOR, useClass: GrpcAuthInterceptor },
    Reflector,
    DomainManagerService,
    DomainManagerRepository,
    NamecheapService,
    CloudflareService,
  ],
  exports: [DomainManagerService],
})
export class DomainManagerModule {}
