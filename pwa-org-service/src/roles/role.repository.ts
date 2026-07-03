import { Injectable } from "@nestjs/common";
import { Prisma, PrismaService } from "../../../pwa-prisma/src";
import {
  PaginationQueryDto,
  RoleFilterQueryDto,
  ScopeType,
} from "../../../pwa-shared/src";

@Injectable()
export class RoleRepository {
  constructor(private prisma: PrismaService) {}

  private get roleInclude() {
    return {
      team: true,
      accessProfile: true,
    };
  }

  async getUserPriority(
    userId: string,
    scope: ScopeType,
    contextId?: string,
  ): Promise<number> {
    let priority = 999;

    if (scope === ScopeType.SYSTEM) {
      const user = await this.prisma.systemUser.findUnique({
        where: { userProfileId: userId },
        select: { role: { select: { priority: true } } },
      });
      if (user?.role) priority = user.role.priority;
    } else if (scope === ScopeType.CAMPAIGN && contextId) {
      const user = await this.prisma.campaignUser.findUnique({
        where: { userProfileId: userId },
        select: { role: { select: { priority: true } } },
      });
      if (user?.role) priority = user.role.priority;
    } else if (scope === ScopeType.TEAM && contextId) {
      const user = await this.prisma.teamUser.findUnique({
        where: { userProfileId: userId },
        select: { role: { select: { priority: true } } },
      });
      if (user?.role) priority = user.role.priority;
    }

    return priority;
  }

  async findById(id: number) {
    return this.prisma.role.findUnique({
      where: { id },
      include: this.roleInclude,
    });
  }

  async findByNameAndContext(
    name: string,
    scope: ScopeType,
    contextId?: string,
  ) {
    const where: Prisma.RoleWhereInput = { name, scope };

    if (scope === ScopeType.CAMPAIGN && contextId) where.campaignId = contextId;
    else if (scope === ScopeType.TEAM && contextId) where.teamId = contextId;
    else {
      where.campaignId = null;
      where.teamId = null;
    }

    return this.prisma.role.findFirst({
      where,
      include: this.roleInclude,
    });
  }

  async findByPriorityAndContext(
    priority: number,
    scope: ScopeType,
    contextId?: string,
  ) {
    const where: Prisma.RoleWhereInput = { priority, scope };

    if (scope === ScopeType.CAMPAIGN && contextId) where.campaignId = contextId;
    else if (scope === ScopeType.TEAM && contextId) where.teamId = contextId;
    else {
      where.campaignId = null;
      where.teamId = null;
    }

    return this.prisma.role.findFirst({
      where,
      include: this.roleInclude,
    });
  }

  async findAll(
    pagination: PaginationQueryDto,
    filters: RoleFilterQueryDto & {
      scope?: string;
      contextId?: string;
      userScope?: string;
      userContextId?: string;
    },
  ) {
    const { limit = 10, offset = 0 } = pagination;
    const {
      campaignId,
      teamId,
      search,
      scope,
      contextId,
      userScope,
      userContextId,
    } = filters;

    // Protected roles (e.g. "Company owner") are hidden from the role
    // management list — filtered at the repository level.
    const andConditions: Prisma.RoleWhereInput[] = [{ isProtected: false }];

    if (userScope === ScopeType.CAMPAIGN && userContextId) {
      andConditions.push({
        OR: [
          { campaignId: userContextId },
          { team: { campaignId: userContextId } },
        ],
      });
    } else if (userScope === ScopeType.TEAM && userContextId) {
      andConditions.push({ teamId: userContextId });
    } else if (scope === ScopeType.CAMPAIGN) {
      andConditions.push({ campaignId: contextId });
    } else if (scope === ScopeType.TEAM) {
      andConditions.push({ teamId: contextId });
    }

    if (campaignId) andConditions.push({ campaignId });
    if (teamId) andConditions.push({ teamId });

    if (search) {
      andConditions.push({
        OR: [
          { name: { contains: search, mode: "insensitive" } },
          { description: { contains: search, mode: "insensitive" } },
        ],
      });
    }

    const where: Prisma.RoleWhereInput = { AND: andConditions };

    const [items, total] = await this.prisma.$transaction([
      this.prisma.role.findMany({
        where,
        take: Number(limit),
        skip: Number(offset),
        include: this.roleInclude,
        orderBy: { createdAt: "asc" },
      }),
      this.prisma.role.count({ where }),
    ]);

    return { items, total };
  }

  /**
   * Creates a role together with its OWN, non-shared RoleAccessProfile row
   * (1:1 cardinality). `profileData` may be partial/empty — the
   * RoleAccessProfile model defaults are applied by Prisma for any field
   * not provided.
   */
  async create(
    roleData: Omit<Prisma.RoleUncheckedCreateInput, "accessProfileId">,
    profileData: Prisma.RoleAccessProfileCreateInput,
  ) {
    return this.prisma.$transaction(async (tx) => {
      const profile = await tx.roleAccessProfile.create({ data: profileData });

      return tx.role.create({
        data: { ...roleData, accessProfileId: profile.id },
        include: this.roleInclude,
      });
    });
  }

  async update(
    roleId: number,
    roleData: Prisma.RoleUncheckedUpdateInput,
    profileId: string | null,
    profileData?: Prisma.RoleAccessProfileUpdateInput,
  ) {
    return this.prisma.$transaction(async (tx) => {
      if (profileData && Object.keys(profileData).length > 0) {
        if (profileId) {
          // Profile belongs solely to this role → mutate IN PLACE
          await tx.roleAccessProfile.update({
            where: { id: profileId },
            data: profileData,
          });
        } else {
          // fail-safe: role without a profile → create and link one
          const profile = await tx.roleAccessProfile.create({
            data: profileData as Prisma.RoleAccessProfileCreateInput,
          });
          roleData.accessProfileId = profile.id;
        }
      }

      return tx.role.update({
        where: { id: roleId },
        data: roleData,
        include: this.roleInclude,
      });
    });
  }

  /**
   * Updates a role's RoleAccessProfile IN PLACE without touching any other role
   * field (used by the UpdateAccessProfile RPC). If the role has no profile yet,
   * creates one and links it (fail-safe).
   */
  async upsertAccessProfile(
    roleId: number,
    profileId: string | null,
    profileData: Prisma.RoleAccessProfileUpdateInput,
  ) {
    return this.prisma.$transaction(async (tx) => {
      if (profileId) {
        await tx.roleAccessProfile.update({
          where: { id: profileId },
          data: profileData,
        });
      } else {
        const profile = await tx.roleAccessProfile.create({
          data: profileData as Prisma.RoleAccessProfileCreateInput,
        });
        await tx.role.update({
          where: { id: roleId },
          data: { accessProfileId: profile.id },
        });
      }

      return tx.role.findUniqueOrThrow({
        where: { id: roleId },
        include: this.roleInclude,
      });
    });
  }

  /** Count users assigned to a role across all scopes. */
  async countActiveUsers(roleId: number): Promise<number> {
    const [systemCount, campaignCount, teamCount] =
      await this.prisma.$transaction([
        this.prisma.systemUser.count({ where: { roleId } }),
        this.prisma.campaignUser.count({ where: { roleId } }),
        this.prisma.teamUser.count({ where: { roleId } }),
      ]);

    return systemCount + campaignCount + teamCount;
  }

  async delete(id: number) {
    return this.prisma.$transaction(async (tx) => {
      const role = await tx.role.findUnique({
        where: { id },
        select: { accessProfileId: true },
      });

      await tx.role.delete({ where: { id } });

      // RoleAccessProfile is 1:1 and owned by this role — clean up the orphan.
      if (role?.accessProfileId) {
        await tx.roleAccessProfile.delete({
          where: { id: role.accessProfileId },
        });
      }
    });
  }

  async findUserCampaignId(userId: string): Promise<string | null> {
    const cu = await this.prisma.campaignUser.findUnique({
      where: { userProfileId: userId },
      select: { campaignId: true },
    });
    if (cu) return cu.campaignId;

    const tu = await this.prisma.teamUser.findUnique({
      where: { userProfileId: userId },
      select: { team: { select: { campaignId: true } } },
    });
    return tu?.team?.campaignId ?? null;
  }

  async findUserTeamId(userId: string): Promise<string | null> {
    const tu = await this.prisma.teamUser.findUnique({
      where: { userProfileId: userId },
      select: { teamId: true },
    });
    return tu?.teamId ?? null;
  }

  async findTeamCampaignId(teamId: string): Promise<string | null> {
    const team = await this.prisma.team.findUnique({
      where: { id: teamId },
      select: { campaignId: true },
    });
    return team?.campaignId ?? null;
  }

  async assignUserToContext(
    userProfileId: string,
    roleId: number,
    scope: ScopeType,
    contextId?: string,
  ) {
    if (scope === ScopeType.CAMPAIGN) {
      if (!contextId) throw new Error("Context ID required");
      return this.prisma.campaignUser.upsert({
        where: { userProfileId },
        update: { campaignId: contextId, roleId },
        create: { userProfileId, campaignId: contextId, roleId },
      });
    } else if (scope === ScopeType.TEAM) {
      if (!contextId) throw new Error("Context ID required");
      return this.prisma.teamUser.upsert({
        where: { userProfileId },
        update: { teamId: contextId, roleId },
        create: { userProfileId, teamId: contextId, roleId },
      });
    } else if (scope === ScopeType.SYSTEM) {
      return this.prisma.systemUser.upsert({
        where: { userProfileId },
        update: { roleId },
        create: { userProfileId, roleId },
      });
    }
  }

  async updateMemberRole(
    userProfileId: string,
    teamId: string,
    campaignId: string,
    roleId: number,
    scope: ScopeType,
  ) {
    const member =
      scope === ScopeType.TEAM
        ? await this.prisma.teamUser.findFirst({
            where: { userProfileId, teamId },
          })
        : await this.prisma.campaignUser.findFirst({
            where: { userProfileId, campaignId },
          });

    if (!member) throw new Error("Member not found in team");

    return scope === ScopeType.TEAM
      ? await this.prisma.teamUser.update({
          where: { id: member.id },
          data: { roleId },
        })
      : await this.prisma.campaignUser.update({
          where: { id: member.id },
          data: { roleId },
        });
  }

  async updateCampaignMemberRole(
    userProfileId: string,
    roleId: number,
    campaignId: string,
  ) {
    return this.prisma.campaignUser.upsert({
      where: { userProfileId },
      update: { roleId },
      create: { userProfileId, campaignId, roleId },
    });
  }

  async isCampaignOwner(userId: string, campaignId: string): Promise<boolean> {
    const membership = await this.prisma.campaignUser.findFirst({
      where: {
        userProfileId: userId,
        campaignId,
        role: { priority: { lte: 20 } },
      },
    });
    return !!membership;
  }
}
