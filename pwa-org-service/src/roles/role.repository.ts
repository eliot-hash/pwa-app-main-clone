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
      accessProfile: {
        include: {
          accessProfile: {
            include: {
              globalRules: true,
            },
          },
        },
      },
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

    const andConditions: Prisma.RoleWhereInput[] = [];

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

    const where: Prisma.RoleWhereInput =
      andConditions.length > 0 ? { AND: andConditions } : {};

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

  async create(
    roleData: Prisma.RoleCreateInput,
    accessProfileName: string,
    globalRulesData: Prisma.GlobalAccessRulesCreateInput,
  ) {
    return this.prisma.$transaction(async (tx) => {
      let role = await tx.role.create({ data: roleData });
      const profile = await tx.accessProfile.create({
        data: {
          name: accessProfileName,
          globalRules: {
            create: globalRulesData,
          },
        },
      });

      await tx.roleAccess.create({
        data: { roleId: role.id, accessProfileId: profile.id },
      });

      role = await tx.role.findUniqueOrThrow({
        where: { id: role.id },
        include: {
          accessProfile: {
            include: {
              accessProfile: {
                include: { globalRules: true },
              },
            },
          },
        },
      });
      return role;
    });
  }

  async update(
    roleId: number,
    roleData: Prisma.RoleUpdateInput,
    profileId: string,
    globalRulesData: Prisma.GlobalAccessRulesUpdateInput,
  ) {
    return this.prisma.$transaction(async (tx) => {
      if (Object.keys(globalRulesData).length > 0) {
        await tx.accessProfile.update({
          where: { id: profileId },
          data: { globalRules: { update: globalRulesData } },
        });
      }

      return tx.role.update({
        where: { id: roleId },
        data: roleData,
        include: this.roleInclude,
      });
    });
  }

  async delete(id: number) {
    return this.prisma.$transaction(async (tx) => {
      const relation = await tx.roleAccess.findUnique({
        where: { roleId: id },
        include: { accessProfile: true },
      });

      await tx.role.delete({ where: { id } });

      if (relation && relation.accessProfile) {
        const profile = relation.accessProfile;
        await tx.accessProfile.delete({ where: { id: profile.id } });

        if (profile.globalRulesId) {
          await tx.globalAccessRules.delete({
            where: { id: profile.globalRulesId },
          });
        }
      }
    });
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

  async isTeamLead(userId: string, teamId: string): Promise<boolean> {
    const team = await this.prisma.team.findUnique({
      where: { id: teamId },
      select: { teamLead: { select: { userProfileId: true } } },
    });
    return team?.teamLead?.userProfileId === userId;
  }

  async isCampaignOwner(userId: string, campaignId: string): Promise<boolean> {
    const membership = await this.prisma.campaignUser.findFirst({
      where: { userProfileId: userId, campaignId, role: { priority: { lte: 20 } } },
    });
    return !!membership;
  }
}
