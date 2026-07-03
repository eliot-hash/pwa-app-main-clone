import { Module } from "@nestjs/common";
import { ClientsModule, Transport } from "@nestjs/microservices";
import { join } from "path";
import { MemberService } from "./member.service";
import { MemberGrpcController } from "./member.controller";
import { PrismaModule } from "../../../pwa-prisma/src";
import { MemberRepository } from "./member.repository";
import { IsRoleExists } from "../common/pipes/is-role-exists.pipe";
import { IsUserProfileExists } from "../common/pipes/is-user-profile-exists.pipe";
import { RefreshStore } from "../../../pwa-shared/src/modules/auth/common/refresh.store";

const AUTH_PROTO_DIR = join(process.env.PROTO_DIR || process.cwd(), "protos");

@Module({
  imports: [
    PrismaModule,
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
  controllers: [MemberGrpcController],
  providers: [
    MemberService,
    MemberRepository,
    RefreshStore,
    IsRoleExists,
    IsUserProfileExists,
  ],
  exports: [MemberService],
})
export class MemberModule {}
