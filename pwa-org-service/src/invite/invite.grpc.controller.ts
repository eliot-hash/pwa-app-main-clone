import { Controller, UseInterceptors } from "@nestjs/common";
import { GrpcMethod, Payload } from "@nestjs/microservices";
import { InviteService } from "./invite.service";
import {
  CreateInviteDto,
  GrpcAuthInterceptor,
  ScopeType,
  Audit,
} from "../../../pwa-shared/src";
import { ScopeInterceptor } from "../../../pwa-shared/src/common/interceptors/scope.interceptor";
import { AllowedScopes } from "../../../pwa-shared/src/common/decorators/check-scope.decorator";
import { AllowAnonymous } from "../../../pwa-shared/src/modules/auth/decorators/allow-anon.decorator";
import { GrpcUser } from "../../../pwa-shared/src/modules/auth/decorators/grpc-user.decorator";
import { UserPayload } from "../../../pwa-shared/src/types/auth/dto/user-payload.dto";

@Controller()
@UseInterceptors(GrpcAuthInterceptor, ScopeInterceptor)
export class InviteGrpcController {
  constructor(private readonly service: InviteService) {}

  @GrpcMethod("InviteService", "Create")
  @AllowedScopes(ScopeType.SYSTEM, ScopeType.CAMPAIGN)
  @Audit({ action: "invite.create", entityType: "Invite" })
  async create(@Payload() dto: CreateInviteDto, @GrpcUser() user: UserPayload) {
    return this.service.create(dto, user);
  }

  @GrpcMethod("InviteService", "FindAll")
  @AllowedScopes(ScopeType.SYSTEM, ScopeType.CAMPAIGN)
  async findAll(@Payload() _data: any, @GrpcUser() user: UserPayload) {
    return this.service.findAll(user);
  }

  @GrpcMethod("InviteService", "Revoke")
  @AllowedScopes(ScopeType.SYSTEM, ScopeType.CAMPAIGN)
  @Audit({ action: "invite.revoke", entityType: "Invite", entityIdFrom: "arg" })
  async revoke(@Payload() data: { id: string }, @GrpcUser() user: UserPayload) {
    return this.service.revoke(data.id, user);
  }

  // Public — called from the registration page; never leaks why an invite is inactive.
  @AllowAnonymous()
  @GrpcMethod("InviteService", "Validate")
  async validate(@Payload() data: { token: string }) {
    return this.service.validate(data.token);
  }

  // Service-to-service — called by auth-service during registration consume.
  @AllowAnonymous()
  @GrpcMethod("InviteService", "Consume")
  async consume(@Payload() data: { token: string; userId: string }) {
    return this.service.consume(data.token, data.userId);
  }
}
