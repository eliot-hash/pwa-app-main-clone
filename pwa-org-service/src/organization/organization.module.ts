import { Module } from "@nestjs/common";
import { GrpcAuthModule } from "../../../pwa-shared/src/modules/auth/grpc-auth.module";
import { ClientsModule, Transport } from "@nestjs/microservices";
import { join } from "path";
import { OrganizationGrpcController } from "./organization.grpc.controller";
import { OrganizationService } from "./organization.service";
import { OrganizationRepository } from "./organization.repository";
import { PrismaModule } from "../../../pwa-prisma/src";
import { RoleModule } from "../roles/role.module";

const AUTH_PROTO_DIR = join(process.env.PROTO_DIR || process.cwd(), "protos");
@Module({
  imports: [
    GrpcAuthModule,
    PrismaModule,
    RoleModule,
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
  controllers: [OrganizationGrpcController],
  providers: [OrganizationService, OrganizationRepository],
  exports: [OrganizationService, OrganizationRepository],
})
export class OrganizationModule {}
