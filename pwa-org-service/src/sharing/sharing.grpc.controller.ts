import { Controller, UseInterceptors } from "@nestjs/common";
import { GrpcMethod, Payload } from "@nestjs/microservices";
import { SharingService } from "./sharing.service";
import {
  ShareWithRoleDto,
  ShareWithUserDto,
  RevokeShareDto,
  UpdateShareDto,
  GetObjectSharesDto,
  ResourceType,
  AccessLevel,
  GrpcAuthInterceptor,
} from "../../../pwa-shared/src";
import { GlobalSharingInterceptor } from "../../../pwa-shared/src/common/interceptors/global-sharing.interceptor";
import { RequireGlobalAccess } from "../../../pwa-shared/src/common/decorators/access.decorators";
import { GrpcUser } from "../../../pwa-shared/src/modules/auth/decorators/grpc-user.decorator";
import { UserPayload } from "../../../pwa-shared/src/types/auth/dto/user-payload.dto";

@Controller()
@UseInterceptors(GrpcAuthInterceptor, GlobalSharingInterceptor)
export class SharingGrpcController {
  constructor(private readonly service: SharingService) {}

  @GrpcMethod("SharingService", "ShareWithRole")
  @RequireGlobalAccess(ResourceType.SHARING, AccessLevel.Manage)
  async shareWithRole(@Payload() data: ShareWithRoleDto, @GrpcUser() user: UserPayload) {
    return this.service.shareWithRole(data, user);
  }

  @GrpcMethod("SharingService", "ShareWithUser")
  @RequireGlobalAccess(ResourceType.SHARING, AccessLevel.Manage)
  async shareWithUser(@Payload() data: ShareWithUserDto, @GrpcUser() user: UserPayload) {
    return this.service.shareWithUser(data, user);
  }

  @GrpcMethod("SharingService", "GetObjectShares")
  @RequireGlobalAccess(ResourceType.SHARING, AccessLevel.Manage)
  async getObjectShares(@Payload() data: GetObjectSharesDto) {
    return this.service.getObjectShares(data.workingObjectId);
  }

  @GrpcMethod("SharingService", "RevokeShare")
  @RequireGlobalAccess(ResourceType.SHARING, AccessLevel.Manage)
  async revokeShare(@Payload() data: RevokeShareDto, @GrpcUser() user: UserPayload) {
    return this.service.revokeShare(data.shareId, data.type, user);
  }

  @GrpcMethod("SharingService", "UpdateShare")
  @RequireGlobalAccess(ResourceType.SHARING, AccessLevel.Manage)
  async updateShare(@Payload() data: UpdateShareDto) {
    return this.service.updateShare(data);
  }
}
