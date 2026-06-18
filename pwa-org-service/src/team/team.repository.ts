import { Injectable } from "@nestjs/common";
import { Prisma, PrismaService, TeamUser } from "../../../pwa-prisma/src";
import { PaginationQueryDto, ScopeType } from "../../../pwa-shared/src";
import {
  SharableEntityRepository,
  CrudRules,
} from "../../../pwa-shared/src/common/abstracts/sharable-entity.repository";

@Injectable()
export class TeamRepository extends SharableEntityRepository {
  constructor(private readonly prisma: PrismaService) {
    super();
  }

  async createTeamTransaction(
    teamData: Prisma.TeamUncheckedCreateInput,
    woData: Prisma.WorkingObjectCreateInput,
    creatorId: string | undefined,
  ) {
    return this.prisma.$transaction(async (tx) => {
      const team = await tx.team.create({ data: teamData });
      const wo = await tx.workingObject.create({ data: woData });
      await tx.workingObjectTeam.create({
        data: { teamId: team.id, workingObjectId: wo.id },
      });

      if (creatorId) {
        const crud = await tx.crudAccessRules.create({
          data: { read: true, update: true, delete: true, create: true },
        });
        const profile = await tx.accessProfile.create({
          data: { name: `auto-${crud.id}`, crudRulesId: crud.id },
        });
        await tx.shareUserProfile.create({
          data: {
            workingObjectId: wo.id,
            userProfileId: creatorId,
            accessProfileId: profile.id,
            createdBy: creatorId,
          },
        });
      }

      return team;
    });
  }

  async findById(id: string) {
    return this.prisma.team.findUnique({
      where: { id },
      include: {
        teamLead: { include: { profile: true, role: true } },
        members: { include: { profile: true, role: true } },
        workingObjectLink: { select: { workingObjectId: true } },
      },
    });
  }

  async findAll(pagination: PaginationQueryDto, where: Prisma.TeamWhereInput) {
    const take = Number(pagination.limit) || 10;
    const skip = Number(pagination.offset) || 0;

    const [items, total] = await this.prisma.$transaction([
      this.prisma.team.findMany({
        where,
        take,
        skip,
        include: {
          teamLead: { include: { profile: true, role: true } },
          members: { include: { profile: true, role: true } },
          workingObjectLink: { select: { workingObjectId: true } },
        },
        orderBy: { createdAt: "desc" },
      }),
      this.prisma.team.count({ where }),
    ]);

    return { items, total };
  }

  async update(id: string, data: Prisma.TeamUncheckedUpdateInput) {
    return this.prisma.team.update({
      where: { id },
      data,
      include: { members: { include: { profile: true, role: true } } },
    });
  }

  async delete(teamId: string, campaignId: string) {
    return this.prisma.$transaction(async (tx) => {
      const teamMembers = await tx.teamUser.findMany({
        where: { teamId },
        select: { userProfileId: true, roleId: true },
      });

      for (const member of teamMembers) {
        await tx.campaignUser.upsert({
          where: { userProfileId: member.userProfileId },
          create: {
            userProfileId: member.userProfileId,
            campaignId,
            roleId: member.roleId,
          },
          update: {
            roleId: member.roleId,
          },
        });

        await tx.userProfile.update({
          where: { id: member.userProfileId },
          data: { scope: ScopeType.CAMPAIGN },
        });
      }

      await tx.teamUser.deleteMany({ where: { teamId } });
      await tx.role.deleteMany({ where: { scope: ScopeType.TEAM, teamId } });

      const woTeam = await tx.workingObjectTeam.findUnique({
        where: { teamId },
      });
      if (woTeam) {
        const woId = woTeam.workingObjectId;

        const shares = await tx.shareUserProfile.findMany({
          where: { workingObjectId: woId },
          include: { accessProfile: { include: { crudRules: true } } },
        });
        const roleShares = await tx.shareRole.findMany({
          where: { workingObjectId: woId },
          include: { accessProfile: { include: { crudRules: true } } },
        });

        const accessProfileIds = [
          ...shares.map((s) => s.accessProfileId),
          ...roleShares.map((s) => s.accessProfileId),
        ];
        const crudRulesIds = [
          ...shares.map((s) => s.accessProfile?.crudRulesId),
          ...roleShares.map((s) => s.accessProfile?.crudRulesId),
        ].filter(Boolean) as string[];

        await tx.shareUserProfile.deleteMany({
          where: { workingObjectId: woId },
        });
        await tx.shareRole.deleteMany({ where: { workingObjectId: woId } });
        await tx.workingObjectTeam.delete({ where: { teamId } });
        await tx.workingObjectTeamUser.deleteMany({
          where: { workingObjectId: woId },
        });

        if (accessProfileIds.length) {
          await tx.accessProfile.deleteMany({
            where: { id: { in: accessProfileIds } },
          });
        }
        if (crudRulesIds.length) {
          await tx.crudAccessRules.deleteMany({
            where: { id: { in: crudRulesIds } },
          });
        }

        await tx.workingObject.delete({ where: { id: woId } });
      }

      await tx.team.delete({ where: { id: teamId } });
    });
  }

  async addMember(
    data: Prisma.TeamUserUncheckedCreateInput,
    scope: ScopeType,
  ): Promise<any> {
    return this.prisma.$transaction(async (tx) => {
      const userId = data.userProfileId;

      if (scope === ScopeType.CAMPAIGN) {
        await tx.campaignUser.deleteMany({
          where: { userProfileId: userId },
        });
      }

      const result = await tx.teamUser.upsert({
        where: { userProfileId: userId },
        update: {
          roleId: data.roleId,
          teamId: data.teamId,
        },
        create: data,
        include: { profile: true, role: true },
      });

      await tx.userProfile.update({
        where: { id: userId },
        data: { scope: ScopeType.TEAM },
      });

      return result;
    });
  }

  async findMember(teamId: string, userId: string) {
    return this.prisma.teamUser.findUnique({
      where: { userProfileId: userId },
    });
  }

  async hasLead(teamId: string): Promise<boolean> {
    const team = await this.prisma.team.findUnique({
      where: { id: teamId },
      select: {
        teamLeadId: true,
        members: {
          where: { role: { priority: 40 } },
          select: { id: true },
        },
      },
    });
    return !!team?.teamLeadId || (team?.members?.length ?? 0) > 0;
  }

  async removeMember(userId: string) {
    return this.prisma.$transaction(async (tx) => {
      const teamMember = await tx.teamUser.findFirst({
        where: { userProfileId: userId },
        include: { team: true },
      });

      if (teamMember) {
        const campaignId = teamMember.team.campaignId;

        await tx.campaignUser.upsert({
          where: { userProfileId: userId },
          create: {
            userProfileId: userId,
            campaignId,
            roleId: teamMember.roleId,
          },
          update: {
            roleId: teamMember.roleId,
          },
        });

        await tx.teamUser.delete({
          where: { id: teamMember.id },
        });

        await tx.userProfile.update({
          where: { id: userId },
          data: { scope: ScopeType.CAMPAIGN },
        });
      }
    });
  }

  async getCrudRulesMap(
    userId: string,
    scope: ScopeType,
    contextId: string | undefined,
    workingObjectIds: string[],
  ): Promise<Map<string, CrudRules>> {
    const full: CrudRules = {
      read: true,
      update: true,
      delete: true,
      create: true,
    };

    if (scope === ScopeType.SYSTEM || scope === ScopeType.CAMPAIGN) {
      return new Map(workingObjectIds.map((id) => [id, full]));
    }

    const teamUser = await this.prisma.teamUser.findFirst({
      where: { userProfileId: userId },
      select: { roleId: true },
    });

    const [roleShares, personalShares] = await Promise.all([
      teamUser?.roleId
        ? this.prisma.shareRole.findMany({
            where: {
              workingObjectId: { in: workingObjectIds },
              roleId: teamUser.roleId,
            },
            include: { accessProfile: { include: { crudRules: true } } },
          })
        : Promise.resolve([]),
      this.prisma.shareUserProfile.findMany({
        where: {
          workingObjectId: { in: workingObjectIds },
          userProfileId: userId,
        },
        include: { accessProfile: { include: { crudRules: true } } },
      }),
    ]);

    const result = new Map<string, CrudRules>();

    for (const share of roleShares) {
      const r = share.accessProfile?.crudRules;
      if (r)
        result.set(share.workingObjectId, {
          read: r.read,
          update: r.update,
          delete: r.delete,
          create: r.create,
        });
    }

    for (const share of personalShares) {
      const r = share.accessProfile?.crudRules;
      if (r)
        result.set(share.workingObjectId, {
          read: r.read,
          update: r.update,
          delete: r.delete,
          create: r.create,
        });
    }

    return result;
  }

  async findByNameInCampaign(
    name: string,
    campaignId: string,
    excludeId?: string,
  ) {
    return this.prisma.team.findFirst({
      where: {
        name,
        campaignId,
        ...(excludeId ? { id: { not: excludeId } } : {}),
      },
      select: { id: true },
    });
  }

  async findCampaignMember(campaignId: string, userId: string) {
    return this.prisma.campaignUser.findFirst({
      where: { campaignId, userProfileId: userId },
    });
  }

  async transferWorkingObjectOwnership(teamId: string, newTeamUserId: string) {
    const woTeam = await this.prisma.workingObjectTeam.findUnique({
      where: { teamId },
    });
    if (!woTeam) return;

    await this.prisma.workingObjectTeamUser.deleteMany({
      where: {
        workingObjectId: woTeam.workingObjectId,
        relation: "Owner",
      },
    });

    await this.prisma.workingObjectTeamUser.create({
      data: {
        workingObjectId: woTeam.workingObjectId,
        teamUserId: newTeamUserId,
        relation: "Owner",
      },
    });
  }
}
