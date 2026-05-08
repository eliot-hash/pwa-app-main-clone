import { Injectable } from "@nestjs/common";
import { Prisma, PrismaService, WorkingObjectType } from "../../../pwa-prisma/src";
import {
  CreatePixelTokenDto,
  PaginationQueryDto,
  PixelTokenFiltersQueryDto,
  ScopeType,
  UpdatePixelTokenDto,
} from "../../../pwa-shared/src";
import { UserPayload } from "../../../pwa-shared/src/types/auth/dto/user-payload.dto";

@Injectable()
export class PixelTokenRepository {
  constructor(private readonly prisma: PrismaService) {}

  async create(data: CreatePixelTokenDto) {
    const { id, token, description, ownerId, campaignId, teamId } = data;
    return this.prisma.pixelToken.create({
      data: { id, token, description, ownerId, campaignId, teamId },
    });
  }

  async createWorkingObjectWithShare(pixelTokenId: string, creatorUserProfileId: string): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      const crud = await tx.crudAccessRules.create({
        data: { read: true, update: true, delete: true, create: true },
      });
      const profile = await tx.accessProfile.create({
        data: { name: `auto-${crud.id}`, crudRulesId: crud.id },
      });
      const wo = await tx.workingObject.create({
        data: { type: WorkingObjectType.PIXEL_TOKEN },
      });
      await tx.workingObjectPixelToken.create({
        data: { workingObjectId: wo.id, pixelTokenId },
      });
      await tx.shareUserProfile.create({
        data: {
          workingObjectId: wo.id,
          userProfileId: creatorUserProfileId,
          accessProfileId: profile.id,
          createdBy: creatorUserProfileId,
        },
      });
    });
  }

  async findAll(
    pagination: PaginationQueryDto,
    filters: PixelTokenFiltersQueryDto,
    user: UserPayload,
  ) {
    const { limit = 10, offset = 0 } = pagination;
    const take = Number(limit);
    const skip = Number(offset);

    const where: Prisma.PixelTokenWhereInput = {};

    if (user.scope === ScopeType.CAMPAIGN) {
      where.campaignId = user.contextId;
    } else if (user.scope === ScopeType.TEAM) {
      where.teamId = user.contextId;
    }

    if (filters.ownerUsername) {
      where.owner = {
        username: { contains: filters.ownerUsername, mode: "insensitive" },
      };
    }

    if (filters.campaignName) {
      where.campaign = {
        name: { contains: filters.campaignName, mode: "insensitive" },
      };
    }

    if (filters.teamName) {
      where.team = {
        name: { contains: filters.teamName, mode: "insensitive" },
      };
    }

    if (filters.search) {
      where.OR = [
        { token: { contains: filters.search, mode: "insensitive" } },
        { description: { contains: filters.search, mode: "insensitive" } },
        {
          owner: {
            username: { contains: filters.search, mode: "insensitive" },
          },
        },
      ];
    }

    const [items, total] = await this.prisma.$transaction([
      this.prisma.pixelToken.findMany({
        where,
        take,
        skip,
        orderBy: { createdAt: "desc" },
        include: {
          owner: { select: { username: true, email: true } },
          campaign: { select: { id: true, name: true } },
          team: { select: { id: true, name: true } },
          workingObjectLink: { select: { workingObjectId: true } },
        },
      }),
      this.prisma.pixelToken.count({ where }),
    ]);

    return { items, total };
  }

  async findOne(id: string) {
    return this.prisma.pixelToken.findUnique({
      where: { id },
      include: { workingObjectLink: { select: { workingObjectId: true } } },
    });
  }
  async findOneByToken(token: string) {
    return this.prisma.pixelToken.findUnique({
      where: { token },
    });
  }

  async update(data: UpdatePixelTokenDto) {
    const id = data.id;
    delete data.id;
    return this.prisma.pixelToken.update({
      where: { id },
      data,
    });
  }

  async delete(id: string) {
    return this.prisma.$transaction(async (tx) => {
      const woLink = await tx.workingObjectPixelToken.findUnique({
        where: { pixelTokenId: id },
      });

      if (woLink) {
        const woId = woLink.workingObjectId;

        const shares = await tx.shareUserProfile.findMany({
          where: { workingObjectId: woId },
          include: { accessProfile: true },
        });
        const roleShares = await tx.shareRole.findMany({
          where: { workingObjectId: woId },
          include: { accessProfile: true },
        });

        const accessProfileIds = [
          ...shares.map((s) => s.accessProfileId),
          ...roleShares.map((s) => s.accessProfileId),
        ];
        const crudRulesIds = [
          ...shares.map((s) => s.accessProfile?.crudRulesId),
          ...roleShares.map((s) => s.accessProfile?.crudRulesId),
        ].filter(Boolean) as string[];

        await tx.shareUserProfile.deleteMany({ where: { workingObjectId: woId } });
        await tx.shareRole.deleteMany({ where: { workingObjectId: woId } });
        await tx.workingObjectPixelToken.delete({ where: { pixelTokenId: id } });

        if (accessProfileIds.length) {
          await tx.accessProfile.deleteMany({ where: { id: { in: accessProfileIds } } });
        }
        if (crudRulesIds.length) {
          await tx.crudAccessRules.deleteMany({ where: { id: { in: crudRulesIds } } });
        }

        await tx.workingObject.delete({ where: { id: woId } });
      }

      return tx.pixelToken.delete({ where: { id } });
    });
  }

  async getUserCrudRulesMap(
    userId: string,
    scope: ScopeType,
    workingObjectIds: string[],
  ): Promise<Map<string, { read: boolean; update: boolean; delete: boolean; create: boolean }>> {
    const fullAccess = { read: true, update: true, delete: true, create: true };
    const readOnly = { read: true, update: false, delete: false, create: false };

    if (scope === ScopeType.SYSTEM || scope === ScopeType.CAMPAIGN) {
      return new Map(workingObjectIds.map((id) => [id, fullAccess]));
    }

    const teamUser = await this.prisma.teamUser.findFirst({
      where: { userProfileId: userId },
      select: { roleId: true },
    });

    const [roleShares, personalShares] = await Promise.all([
      teamUser?.roleId
        ? this.prisma.shareRole.findMany({
            where: { workingObjectId: { in: workingObjectIds }, roleId: teamUser.roleId },
            include: { accessProfile: { include: { crudRules: true } } },
          })
        : Promise.resolve([]),
      this.prisma.shareUserProfile.findMany({
        where: { workingObjectId: { in: workingObjectIds }, userProfileId: userId },
        include: { accessProfile: { include: { crudRules: true } } },
      }),
    ]);

    const result = new Map<string, { read: boolean; update: boolean; delete: boolean; create: boolean }>();

    for (const share of roleShares) {
      const rules = share.accessProfile?.crudRules;
      if (rules) result.set(share.workingObjectId, { read: rules.read, update: rules.update, delete: rules.delete, create: rules.create });
    }

    for (const share of personalShares) {
      const rules = share.accessProfile?.crudRules;
      if (rules) result.set(share.workingObjectId, { read: rules.read, update: rules.update, delete: rules.delete, create: rules.create });
    }

    for (const id of workingObjectIds) {
      if (!result.has(id)) result.set(id, readOnly);
    }

    return result;
  }

  async findUserMembership(userId: string) {
    const campaignUser = await this.prisma.campaignUser.findFirst({
      where: { userProfileId: userId },
      select: { campaignId: true },
    });

    const teamUser = await this.prisma.teamUser.findFirst({
      where: { userProfileId: userId },
      select: { teamId: true, team: { select: { campaignId: true } } },
    });

    return {
      campaignId:
        campaignUser?.campaignId || teamUser?.team?.campaignId || null,
      teamId: teamUser?.teamId || null,
    };
  }
}
