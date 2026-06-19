import { Controller, UseInterceptors } from "@nestjs/common";
import { GrpcMethod, Payload } from "@nestjs/microservices";
import { RoleService } from "./role.service";
import {
  AccessProfileDto,
  CreateRoleDto,
  UpdateRoleDto,
  RoleFilterQueryDto,
  AssignRoleDto,
  GrpcAuthInterceptor,
  Audit,
} from "../../../pwa-shared/src";
import { GrpcPagination } from "../../../pwa-shared/src/common/decorators/pagination.decorator";
import { PaginationQueryDto } from "../../../pwa-shared/src";
import { GrpcFilters } from "../../../pwa-shared/src/common/decorators/filters.decorator";
import { GrpcUser } from "../../../pwa-shared/src/modules/auth/decorators/grpc-user.decorator";
import { UserPayload } from "../../../pwa-shared/src/types/auth/dto/user-payload.dto";
import { RolePriorityInterceptor } from "../common/interceptors/role-priority.interceptor";
import { CheckRolePriority } from "../common/decorators/check-role-priority.decorator";
import { IsRoleExists } from "../common/pipes/is-role-exists.pipe";
import { IsUserProfileExists } from "../common/pipes/is-user-profile-exists.pipe";

@Controller()
@UseInterceptors(GrpcAuthInterceptor)
export class RoleGrpcController {
  constructor(private readonly roleService: RoleService) {}

  @GrpcMethod("RoleService", "Create")
  @UseInterceptors(RolePriorityInterceptor)
  @Audit({ action: "role.create", entityType: "Role" })
  async create(@Payload() dto: CreateRoleDto, @GrpcUser() user: UserPayload) {
    return this.roleService.create(
      { ...dto },
      user.scope,
      user.contextId,
      undefined,
      user,
    );
  }

  @GrpcMethod("RoleService", "FindOne")
  async findOne(@Payload() dto: { id: string }, @GrpcUser() user: UserPayload) {
    return this.roleService.findOne(parseInt(dto.id), user);
  }

  @GrpcMethod("RoleService", "FindAll")
  async findAll(
    @GrpcPagination() pagination: PaginationQueryDto,
    @GrpcFilters() filters: RoleFilterQueryDto,
    @GrpcUser() user: UserPayload,
  ) {
    return this.roleService.findAll(pagination, filters, user);
  }

  @GrpcMethod("RoleService", "Update")
  @CheckRolePriority("id")
  @UseInterceptors(RolePriorityInterceptor)
  @Audit({ action: "role.update", entityType: "Role", entityIdFrom: "arg" })
  async update(
    @Payload(IsRoleExists) dto: UpdateRoleDto,
    @GrpcUser() user: UserPayload,
  ) {
    return this.roleService.update(dto, user);
  }

  @GrpcMethod("RoleService", "Delete")
  @CheckRolePriority("id")
  @UseInterceptors(RolePriorityInterceptor)
  @Audit({ action: "role.delete", entityType: "Role", entityIdFrom: "arg" })
  async delete(
    @Payload(IsRoleExists) dto: { id: string },
    @GrpcUser() user: UserPayload,
  ) {
    return await this.roleService.delete(dto.id, user);
  }

  @GrpcMethod("RoleService", "Assign")
  @CheckRolePriority("roleId")
  @UseInterceptors(RolePriorityInterceptor)
  @Audit({ action: "role.assign", entityType: "Role" })
  async assign(
    @Payload(IsRoleExists, IsUserProfileExists) dto: AssignRoleDto,
    @GrpcUser() user: UserPayload,
  ) {
    return this.roleService.assignRoleToUser(dto, user);
  }

  @GrpcMethod("RoleService", "GetAccessProfile")
  async getAccessProfile(
    @Payload(IsRoleExists) dto: { roleId: string },
  ) {
    return this.roleService.getAccessProfile(dto.roleId);
  }

  @GrpcMethod("RoleService", "UpdateAccessProfile")
  @CheckRolePriority("roleId")
  @UseInterceptors(RolePriorityInterceptor)
  @Audit({ action: "role.update_access_profile", entityType: "Role" })
  async updateAccessProfile(
    @Payload(IsRoleExists) dto: { roleId: string; access: AccessProfileDto },
  ) {
    return this.roleService.updateAccessProfile(dto.roleId, dto.access);
  }
}
