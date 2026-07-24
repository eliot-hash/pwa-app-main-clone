import { Injectable, Logger, ForbiddenException } from "@nestjs/common";
import { OrganizationRepository } from "./organization.repository";
import {
  CreateOrganizationDto,
  PaginationQueryDto,
  UpdateOrganizationDto,
} from "../../../pwa-shared/src";
import { RoleService } from "../roles/role.service";
import {
  SystemRoleName,
  RolePriority,
} from "../../../pwa-shared/src/types/org/roles/enums/role.enums";
import {
  ResourceAccessLevel,
  RoleFilterQueryDto,
  ScopeType,
} from "../../../pwa-shared/src";
import { UserPayload } from "../../../pwa-shared/src/types/auth/dto/user-payload.dto";

@Injectable()
export class OrganizationService {
  private readonly logger = new Logger(OrganizationService.name);

  constructor(
    private readonly repo: OrganizationRepository,
    private readonly roleService: RoleService,
  ) {}

  async create(dto: CreateOrganizationDto, userId: string) {
    dto.ownerId = dto.ownerId || userId;
    const organization = await this.repo.create(dto);

    this.logger.log(`Organization created: ${organization.id}. Initializing roles...`);
    const withOrganization = (roleName: SystemRoleName) =>
      `${roleName} (${organization.name})`;

    const ownerRole = await this.roleService.create(
      {
        name: withOrganization(SystemRoleName.CAMPAIGN_OWNER),
        description: "Full access to all organization resources",
        access: {
          pwaAccess: ResourceAccessLevel.Organization,
          pushesAccess: ResourceAccessLevel.Organization,
          domainsAccess: ResourceAccessLevel.Organization,
          usersAccess: ResourceAccessLevel.Organization,
          tokensAccess: ResourceAccessLevel.Organization,
          billingAccess: ResourceAccessLevel.Organization,
          templatesAccess: ResourceAccessLevel.Organization,
        },
        isProtected: true,
      },
      ScopeType.CAMPAIGN,
      organization.id,
      RolePriority.OWNER,
      undefined,
      true,
    );

    await this.roleService.assignRoleToUser(
      {
        userId: userId,
        roleId: parseInt(ownerRole.id),
      },
      { scope: ScopeType.SYSTEM } as UserPayload,
    );

    await this.roleService.create(
      {
        name: withOrganization(SystemRoleName.TEAM_LEAD),
        description: "Operational Manager",
        access: {
          pwaAccess: ResourceAccessLevel.Team,
          pushesAccess: ResourceAccessLevel.Team,
          domainsAccess: ResourceAccessLevel.Team,
          usersAccess: ResourceAccessLevel.Team,
          tokensAccess: ResourceAccessLevel.Team,
          billingAccess: ResourceAccessLevel.Team,
          templatesAccess: ResourceAccessLevel.Team,
        },
      },
      ScopeType.CAMPAIGN,
      organization.id,
      RolePriority.LEAD,
    );

    await this.roleService.create(
      {
        name: withOrganization(SystemRoleName.MEDIA_BUYER),
        description: "Standard Media Buyer",
        access: {
          pwaAccess: ResourceAccessLevel.Own,
          pushesAccess: ResourceAccessLevel.Own,
          domainsAccess: ResourceAccessLevel.Own,
          usersAccess: ResourceAccessLevel.None,
          tokensAccess: ResourceAccessLevel.Own,
          billingAccess: ResourceAccessLevel.None,
          templatesAccess: ResourceAccessLevel.Own,
        },
      },
      ScopeType.CAMPAIGN,
      organization.id,
      RolePriority.MEMBER,
    );

    return organization;
  }

  async findOne(id: string, user: UserPayload) {
    if (user.scope === ScopeType.CAMPAIGN && user.contextId !== id) {
      throw new ForbiddenException("Access to this organization is denied");
    }
    return await this.repo.findOne(id);
  }

  async findAll(pagination?: PaginationQueryDto, filters?: RoleFilterQueryDto) {
    const { items, total } = await this.repo.findAll(pagination, filters);
    return {
      organizations: items,
      total,
    };
  }

  async update(data: UpdateOrganizationDto, user: UserPayload) {
    if (user.scope === ScopeType.CAMPAIGN && user.contextId !== data.id) {
      throw new ForbiddenException("Cannot update another organization");
    }
    return await this.repo.update(data);
  }

  async delete(id: string, user: UserPayload) {
    if (user.scope === ScopeType.CAMPAIGN && user.contextId !== id) {
      throw new ForbiddenException("Cannot delete another organization");
    }
    return await this.repo.delete(id);
  }

  async upsertMember(userId: string, orgId: string, roleId: number) {
    return this.repo.upsertMember(userId, orgId, roleId);
  }
}
