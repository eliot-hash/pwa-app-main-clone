import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
  OnModuleInit,
} from "@nestjs/common";
import { RpcException } from "@nestjs/microservices";
import { status } from "@grpc/grpc-js";
import { RoleRepository } from "./role.repository";
import {
  RolePriority,
  SystemRoleName,
} from "../../../pwa-shared/src/types/org/roles/enums/role.enums";
import {
  AccessProfileDto,
  AssignRoleDto,
  CreateRoleDto,
  PaginationQueryDto,
  ResourceAccessLevel,
  RoleFilterQueryDto,
  SCOPE_PRIORITY,
  ScopeType,
  UpdateRoleDto,
} from "../../../pwa-shared/src";
import { UserPayload } from "../../../pwa-shared/src/types/auth/dto/user-payload.dto";

@Injectable()
export class RoleService implements OnModuleInit {
  private readonly logger = new Logger(RoleService.name);

  constructor(private repo: RoleRepository) {}

  async onModuleInit() {
    const rootRole = await this.repo.findByNameAndContext(
      SystemRoleName.PRODUCT_OWNER,
      ScopeType.SYSTEM,
    );

    if (!rootRole) {
      this.logger.log(
        `Initializing Root Role: ${SystemRoleName.PRODUCT_OWNER}`,
      );
      await this.repo.create(
        {
          name: SystemRoleName.PRODUCT_OWNER,
          priority: RolePriority.ROOT,
          description: "Super Admin of the entire platform",
          scope: ScopeType.SYSTEM,
          isProtected: true,
        },
        this.fullAccessProfile(ResourceAccessLevel.Organization),
      );
    } else if (!rootRole.isProtected) {
      // Self-heal: under the new model the root role is guarded exclusively by
      // isProtected (the old name-based block is removed), so an existing
      // unprotected root role must be marked protected.
      this.logger.log(
        `Marking existing Root Role "${SystemRoleName.PRODUCT_OWNER}" as protected`,
      );
      await this.repo.update(rootRole.id, { isProtected: true }, null);
    }
  }

  async create(
    dto: CreateRoleDto,
    userScope: ScopeType,
    contextId?: string,
    priority?: number,
    user?: UserPayload,
    allowProtected = false,
  ) {
    if (user && user.scope !== ScopeType.SYSTEM) {
      if (userScope === ScopeType.TEAM && contextId) {
        const usersAccess =
          user.access?.usersAccess ?? ResourceAccessLevel.None;
        if (usersAccess === ResourceAccessLevel.None) {
          throw new ForbiddenException(
            "Insufficient access to manage roles for this team",
          );
        }
      } else if (userScope === ScopeType.CAMPAIGN && contextId) {
        const isOwner = await this.repo.isOrganizationOwner(user.id, contextId);
        if (!isOwner) {
          throw new ForbiddenException(
            "Only the organization owner can create roles for this organization",
          );
        }
      }
    }

    if (dto.isProtected === true && !allowProtected) {
      throw new RpcException({
        code: status.INVALID_ARGUMENT,
        message: "isProtected cannot be set by clients",
      });
    }

    const newPriority = priority ?? RolePriority.MEMBER;

    const roleData: any = {
      name: dto.name,
      description: dto.description,
      priority: newPriority,
      scope: userScope,
    };

    if (allowProtected && dto.isProtected) roleData.isProtected = true;

    if (userScope === ScopeType.CAMPAIGN) {
      if (!contextId) throw new BadRequestException("Organization ID required");
      roleData.orgId = contextId;
    } else if (userScope === ScopeType.TEAM) {
      if (!contextId) throw new BadRequestException("Team ID required");
      roleData.teamId = contextId;
    }

    const exists = await this.repo.findByNameAndContext(
      dto.name,
      userScope,
      contextId,
    );
    if (exists)
      throw new BadRequestException(
        "Role with this name already exists in this context",
      );

    // If access is omitted, an empty object lets Prisma apply the
    // RoleAccessProfile model defaults. If provided, it must be valid against
    // the allowed-levels table BEFORE being written.
    let profileData: any = {};
    if (dto.access) {
      this.validateAccessProfile(dto.access);
      profileData = this.toProfileData(dto.access);
    }

    const role = await this.repo.create(roleData, profileData);

    return this.toRoleResponse(role);
  }

  async update(dto: UpdateRoleDto, user: UserPayload, allowProtected = false) {
    const roleId = parseInt(dto.id);
    const role = await this.repo.findById(roleId);

    if (!role) throw new NotFoundException("Role not found");

    this.assertContextAccess(role, user, "edit");

    if (role.isProtected) {
      throw new RpcException({
        code: status.FAILED_PRECONDITION,
        message: "Role is protected and cannot be edited",
      });
    }

    if (dto.isProtected === true && !allowProtected) {
      throw new RpcException({
        code: status.INVALID_ARGUMENT,
        message: "isProtected cannot be set by clients",
      });
    }

    let profileData: any;
    if (dto.access) {
      this.validateAccessProfile(dto.access);
      profileData = this.toProfileData(dto.access);
    }

    const updatedRole = await this.repo.update(
      roleId,
      { name: dto.name, description: dto.description },
      role.accessProfileId,
      profileData,
    );

    return this.toRoleResponse(updatedRole);
  }

  async findOne(id: number, user: UserPayload) {
    const role = await this.repo.findById(id);

    if (!role) throw new NotFoundException("Role not found");

    this.assertContextAccess(role, user, "view");

    return this.toRoleResponse(role);
  }

  async findByPriorityAndContext(
    priority: number,
    scope: ScopeType,
    contextId: string,
  ) {
    return this.repo.findByPriorityAndContext(priority, scope, contextId);
  }

  async findAll(
    pagination: PaginationQueryDto,
    filters: RoleFilterQueryDto,
    user: UserPayload,
  ) {
    const filtersWithScope = {
      ...filters,
      userScope: user.scope,
      userContextId: user.contextId,
    };

    const result = await this.repo.findAll(pagination, filtersWithScope);
    const mappedRoles = result.items.map((role: any) =>
      this.toRoleResponse(role),
    );

    return {
      roles: mappedRoles,
      total: result.total,
    };
  }

  async assignRoleToUser(dto: AssignRoleDto, user: UserPayload) {
    const roleId = dto.roleId;
    const targetRole = await this.repo.findById(roleId);

    if (!targetRole) throw new NotFoundException("Role not found");

    const operatorLevel = SCOPE_PRIORITY[user.scope] || 0;
    const targetRoleLevel = SCOPE_PRIORITY[targetRole.scope as ScopeType] || 0;

    if (targetRoleLevel > operatorLevel) {
      throw new ForbiddenException(
        `Insufficient privileges: ${user.scope} scope cannot assign ${targetRole.scope} roles`,
      );
    }

    if (user.scope !== ScopeType.SYSTEM) {
      if (targetRole.scope === ScopeType.CAMPAIGN) {
        if (
          user.scope !== ScopeType.CAMPAIGN ||
          user.contextId !== targetRole.orgId
        ) {
          throw new ForbiddenException(
            "Cannot assign role from a different organization",
          );
        }
      } else if (targetRole.scope === ScopeType.TEAM) {
        if (
          user.scope !== ScopeType.TEAM ||
          user.contextId !== targetRole.teamId
        ) {
          throw new ForbiddenException(
            "Cannot assign role from a different team",
          );
        }
      }
    }

    let targetContextId: string | undefined;
    if (targetRole.scope === ScopeType.CAMPAIGN)
      targetContextId = targetRole.orgId!;
    if (targetRole.scope === ScopeType.TEAM)
      targetContextId = targetRole.teamId!;

    if (targetRole.scope === ScopeType.CAMPAIGN) {
      const existingOrganizationId = await this.repo.findUserOrganizationId(dto.userId);
      if (existingOrganizationId && existingOrganizationId !== targetContextId) {
        throw new ForbiddenException(
          "Cannot assign role: user already belongs to a different organization",
        );
      }
    } else if (targetRole.scope === ScopeType.TEAM) {
      const existingTeamId = await this.repo.findUserTeamId(dto.userId);
      if (existingTeamId && existingTeamId !== targetContextId) {
        throw new ForbiddenException(
          "Cannot assign role: user already belongs to a different team",
        );
      }

      const existingOrganizationId = await this.repo.findUserOrganizationId(dto.userId);
      const teamOrganizationId = await this.repo.findTeamOrganizationId(
        targetContextId!,
      );
      if (existingOrganizationId && existingOrganizationId !== teamOrganizationId) {
        throw new ForbiddenException(
          "Cannot assign role: user already belongs to a different organization",
        );
      }
    }

    await this.repo.assignUserToContext(
      dto.userId,
      roleId,
      targetRole.scope as ScopeType,
      targetContextId,
    );

    return { status: "OK", userId: dto.userId, roleId };
  }

  async delete(idStr: string, user: UserPayload): Promise<void> {
    const id = parseInt(idStr);
    const role = await this.repo.findById(id);

    if (!role) throw new NotFoundException("Role not found");

    this.assertContextAccess(role, user, "delete");

    if (role.isProtected) {
      throw new RpcException({
        code: status.FAILED_PRECONDITION,
        message: "Role is protected and cannot be deleted",
      });
    }

    const activeUsers = await this.repo.countActiveUsers(id);
    if (activeUsers > 0) {
      throw new RpcException({
        code: status.FAILED_PRECONDITION,
        message: `Cannot delete role: ${activeUsers} active users assigned. Reassign or delete users first.`,
      });
    }

    await this.repo.delete(id);
  }

  async getAccessProfile(roleId: string) {
    const id = parseInt(roleId);
    const role = await this.repo.findById(id);

    if (!role) throw new NotFoundException("Role not found");

    if (role.isProtected) {
      throw new RpcException({
        code: status.FAILED_PRECONDITION,
        message: "Role is protected",
      });
    }

    return { roleId, access: this.toAccessProfile(role.accessProfile) };
  }

  async updateAccessProfile(roleId: string, access: AccessProfileDto) {
    const id = parseInt(roleId);
    const role = await this.repo.findById(id);

    if (!role) throw new NotFoundException("Role not found");

    if (role.isProtected) {
      throw new RpcException({
        code: status.FAILED_PRECONDITION,
        message: "Role is protected and cannot be edited",
      });
    }

    this.validateAccessProfile(access);

    const updatedRole = await this.repo.upsertAccessProfile(
      id,
      role.accessProfileId,
      this.toProfileData(access),
    );

    return { roleId, access: this.toAccessProfile(updatedRole.accessProfile) };
  }

  async updateMemberRole(
    userId: string,
    teamId: string,
    orgId: string,
    roleId: number,
    scope: ScopeType,
  ) {
    return this.repo.updateMemberRole(
      userId,
      teamId,
      orgId,
      roleId,
      scope,
    );
  }

  async updateOrganizationMemberRole(
    userId: string,
    roleId: number,
    orgId: string,
  ) {
    return this.repo.updateOrganizationMemberRole(userId, roleId, orgId);
  }

  /**
   * Validates an access profile against the allowed levels of table 2.1.
   * Throws INVALID_ARGUMENT listing every offending field. Called before any
   * write (create / update / updateAccessProfile), i.e. BEFORE the
   * AccessProfile → RoleAccessProfile mapping.
   */
  private validateAccessProfile(profile: AccessProfileDto): void {
    const errors: string[] = [];

    if (profile.usersAccess === ResourceAccessLevel.Own) {
      errors.push("usersAccess: Own is not allowed (minimum Team)");
    }
    if (profile.pwaAccess === ResourceAccessLevel.None) {
      errors.push("pwaAccess: None is not allowed (minimum Own)");
    }
    if (profile.domainsAccess === ResourceAccessLevel.None) {
      errors.push("domainsAccess: None is not allowed (minimum Own)");
    }
    if (profile.billingAccess === ResourceAccessLevel.Own) {
      errors.push(
        "billingAccess: Own is not allowed (None, Team or Organization)",
      );
    }

    if (errors.length > 0) {
      throw new RpcException({
        code: status.INVALID_ARGUMENT,
        message: `Invalid access profile: ${errors.join("; ")}`,
      });
    }
  }

  private toProfileData(profile: AccessProfileDto) {
    return {
      pwaAccess: profile.pwaAccess,
      pushesAccess: profile.pushesAccess,
      domainsAccess: profile.domainsAccess,
      usersAccess: profile.usersAccess,
      tokensAccess: profile.tokensAccess,
      billingAccess: profile.billingAccess,
      templatesAccess: profile.templatesAccess,
    };
  }

  private fullAccessProfile(level: ResourceAccessLevel) {
    return {
      pwaAccess: level,
      pushesAccess: level,
      domainsAccess: level,
      usersAccess: level,
      tokensAccess: level,
      billingAccess: level,
      templatesAccess: level,
    };
  }

  private toAccessProfile(profile: any): AccessProfileDto {
    if (!profile) {
      return {
        pwaAccess: ResourceAccessLevel.None,
        pushesAccess: ResourceAccessLevel.None,
        domainsAccess: ResourceAccessLevel.None,
        usersAccess: ResourceAccessLevel.None,
        tokensAccess: ResourceAccessLevel.None,
        billingAccess: ResourceAccessLevel.None,
        templatesAccess: ResourceAccessLevel.None,
      };
    }

    return {
      pwaAccess: profile.pwaAccess,
      pushesAccess: profile.pushesAccess,
      domainsAccess: profile.domainsAccess,
      usersAccess: profile.usersAccess,
      tokensAccess: profile.tokensAccess,
      billingAccess: profile.billingAccess,
      templatesAccess: profile.templatesAccess,
    };
  }

  /** Context (scope) authorization, shared by findOne / update / delete. */
  private assertContextAccess(
    role: any,
    user: UserPayload,
    action: "view" | "edit" | "delete",
  ): void {
    if (user.scope === ScopeType.SYSTEM) return;

    if (role.scope === ScopeType.CAMPAIGN) {
      if (
        user.scope !== ScopeType.CAMPAIGN ||
        user.contextId !== role.orgId
      ) {
        throw new ForbiddenException("Access to this organization role is denied");
      }
    } else if (role.scope === ScopeType.TEAM) {
      const isTeamAdmin =
        user.scope === ScopeType.TEAM && user.contextId === role.teamId;
      const isOrganizationAdminOfTeam =
        user.scope === ScopeType.CAMPAIGN &&
        role.team?.orgId === user.contextId;

      if (!isTeamAdmin && !isOrganizationAdminOfTeam) {
        throw new ForbiddenException("Access to this team role is denied");
      }
    } else if (action !== "view") {
      throw new ForbiddenException(
        `Only system users can ${action} system roles`,
      );
    }
  }

  private toRoleResponse(role: any) {
    return {
      id: role.id.toString(),
      name: role.name,
      description: role.description || "",
      scope: role.scope,
      access: this.toAccessProfile(role.accessProfile),
      priority: role.priority,
      isSystem: role.scope === ScopeType.SYSTEM,
      isProtected: role.isProtected ?? false,
    };
  }
}
