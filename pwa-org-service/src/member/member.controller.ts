import { Controller, UseInterceptors } from "@nestjs/common";
import { GrpcMethod, Payload } from "@nestjs/microservices";
import { ScopeInterceptor } from "../../../pwa-shared/src/common/interceptors/scope.interceptor";
import { AccessInterceptor } from "../../../pwa-shared/src/common/interceptors/access.interceptor";
import { MemberService } from "./member.service";
import {
  ResourceType,
  ResourceAccessLevel,
  MemberFilterQueryDto,
  GrpcAuthInterceptor,
  Audit,
} from "../../../pwa-shared/src";
import { AllowedScopes } from "../../../pwa-shared/src/common/decorators/check-scope.decorator";
import { RequireAccess } from "../../../pwa-shared/src/common/decorators/access.decorator";
import {
  PaginationQueryDto,
  ScopeType,
  CreateTeamMemberDto,
  CreateCampaignMemberDto,
  UpdateMemberRoleDto,
} from "../../../pwa-shared/src";
import { UserPayload } from "../../../pwa-shared/src/types/auth/dto/user-payload.dto";
import { GrpcUser } from "../../../pwa-shared/src/modules/auth/decorators/grpc-user.decorator";
import { GrpcPagination } from "../../../pwa-shared/src/common/decorators/pagination.decorator";
import { GrpcFilters } from "../../../pwa-shared/src/common/decorators/filters.decorator";
import { MemberScopeInterceptor } from "../common/interceptors/member-scope.interceptor";
import { IsRoleBelongsToCampaignInterceptor } from "../common/interceptors/is-role-belongs-to-campaign.interceptor";
import { IsCampaignExists } from "../common/pipes/is-campaign-exists.pipe";
import { IsTeamExists } from "../common/pipes/is-team-exists.pipe";
import { IsRoleExists } from "../common/pipes/is-role-exists.pipe";
import { IsUserProfileExists } from "../common/pipes/is-user-profile-exists.pipe";

@Controller()
@UseInterceptors(GrpcAuthInterceptor, ScopeInterceptor, AccessInterceptor)
export class MemberGrpcController {
  constructor(private readonly service: MemberService) {}

  @GrpcMethod("MemberService", "GetMyProfile")
  async getMyProfile(@Payload() data: any, @GrpcUser() user: UserPayload) {
    return this.service.getMyProfile(user);
  }

  @GrpcMethod("MemberService", "CreateCampaignMember")
  @AllowedScopes(ScopeType.SYSTEM, ScopeType.CAMPAIGN)
  @RequireAccess(ResourceType.USERS, ResourceAccessLevel.Team)
  @UseInterceptors(MemberScopeInterceptor, IsRoleBelongsToCampaignInterceptor)
  @Audit({ action: "member.create_campaign_member", entityType: "User" })
  async createCampaignMember(
    @Payload(IsCampaignExists, IsRoleExists) dto: CreateCampaignMemberDto,
    @GrpcUser() user: UserPayload,
  ) {
    return this.service.createCampaignMember(dto, user);
  }

  @GrpcMethod("MemberService", "CreateTeamLead")
  @AllowedScopes(ScopeType.SYSTEM, ScopeType.CAMPAIGN)
  @RequireAccess(ResourceType.USERS, ResourceAccessLevel.Team)
  @UseInterceptors(MemberScopeInterceptor)
  @Audit({ action: "member.create_team_lead", entityType: "User" })
  async createTeamLead(
    @Payload(IsCampaignExists, IsTeamExists) dto: CreateTeamMemberDto,
    @GrpcUser() user: UserPayload,
  ) {
    return this.service.createTeamLead(dto, user);
  }

  @GrpcMethod("MemberService", "CreateTeamMember")
  @AllowedScopes(ScopeType.SYSTEM, ScopeType.CAMPAIGN, ScopeType.TEAM)
  @RequireAccess(ResourceType.USERS, ResourceAccessLevel.Team)
  @UseInterceptors(MemberScopeInterceptor)
  @Audit({ action: "member.create_team_member", entityType: "User" })
  async createTeamMember(
    @Payload(IsCampaignExists, IsTeamExists) dto: CreateTeamMemberDto,
    @GrpcUser() user: UserPayload,
  ) {
    return this.service.createTeamMember(dto, user);
  }

  @GrpcMethod("MemberService", "UpdateUser")
  @AllowedScopes(ScopeType.SYSTEM, ScopeType.CAMPAIGN, ScopeType.TEAM)
  @RequireAccess(ResourceType.USERS, ResourceAccessLevel.Team)
  @Audit({
    action: "member.update_user",
    entityType: "User",
    entityIdFrom: "arg",
  })
  async updateUser(
    @Payload(IsUserProfileExists)
    dto: { id: string; email?: string; password?: string; username?: string },
    @GrpcUser() user: UserPayload,
  ) {
    return this.service.updateUser(dto, user);
  }

  @GrpcMethod("MemberService", "UpdateMemberRole")
  @AllowedScopes(ScopeType.SYSTEM, ScopeType.CAMPAIGN)
  @RequireAccess(ResourceType.USERS, ResourceAccessLevel.Team)
  @Audit({
    action: "member.update_member_role",
    entityType: "User",
  })
  async updateMemberRole(
    @Payload(IsUserProfileExists, IsRoleExists) dto: UpdateMemberRoleDto,
    @GrpcUser() user: UserPayload,
  ) {
    return this.service.updateMemberRole(dto, user);
  }

  @GrpcMethod("MemberService", "FindAll")
  async findAll(
    @GrpcPagination() pagination: PaginationQueryDto,
    @GrpcFilters() filters: MemberFilterQueryDto,
    @GrpcUser() user: UserPayload,
  ) {
    return this.service.findAll(pagination, filters, user);
  }

  @GrpcMethod("MemberService", "DeleteUser")
  @AllowedScopes(ScopeType.SYSTEM, ScopeType.CAMPAIGN)
  @RequireAccess(ResourceType.USERS, ResourceAccessLevel.Team)
  @Audit({ action: "member.delete_user", entityType: "User" })
  async deleteUser(
    @Payload(IsUserProfileExists) dto: { userId: string },
    @GrpcUser() user: UserPayload,
  ) {
    return this.service.deleteUser(dto.userId, user);
  }
}
