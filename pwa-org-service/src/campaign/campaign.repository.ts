import { Injectable } from "@nestjs/common";
import {
  CreateCampaignDto,
  PaginationQueryDto,
  ScopeType,
  UpdateCampaignDto,
} from "../../../pwa-shared/src";
import { PrismaService } from "../../../pwa-prisma/src";
import { CampaignFiltersQueryDto } from "../../../pwa-shared/src/types/org/campaign/dto/filters-query.dto";
import { Prisma } from "../../../pwa-prisma/src";
import {
  SharableEntityRepository,
  CrudRules,
} from "../../../pwa-shared/src/common/abstracts/sharable-entity.repository";

@Injectable()
export class CampaignRepository extends SharableEntityRepository {
  constructor(private readonly prisma: PrismaService) {}

  async create(data: CreateCampaignDto) {
    return this.prisma.campaign.create({
      data: {
        name: data.name,
        owner: {
          connect: {
            id: data.ownerId,
          },
        },
      },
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

  async findWorkingObjectLink(campaignId: string) {
    return this.prisma.workingObjectCampaign.findUnique({
      where: { campaignId },
    });
  }

  async findOne(id: string) {
    return this.prisma.campaign.findUnique({
      where: { id },
    });
  }

  async findAll(
    pagination?: PaginationQueryDto,
    filters?: CampaignFiltersQueryDto,
  ) {
    const where: Prisma.CampaignWhereInput = filters
      ? {
          ...(filters.ownerUsername
            ? {
                owner: {
                  username: {
                    contains: filters.ownerUsername,
                    mode: "insensitive",
                  },
                },
              }
            : {}),
          ...(filters.search
            ? {
                name: { contains: filters.search, mode: "insensitive" },
              }
            : {}),
        }
      : {};

    const [items, total] = await Promise.all([
      this.prisma.campaign.findMany({
        where,
        take: pagination?.limit || 10,
        skip: pagination?.offset || 0,
        orderBy: { createdAt: "desc" },
        include: {
          owner: true,
        },
      }),
      this.prisma.campaign.count({ where }),
    ]);

    return { items, total };
  }

  async update(data: UpdateCampaignDto) {
    const id = data.id;
    delete data.id;
    return this.prisma.campaign.update({
      where: { id: id },
      data,
    });
  }

  async delete(id: string) {
    return this.prisma.$transaction(async (tx) => {
      await tx.team.deleteMany({
        where: { campaignId: id },
      });

      await tx.campaignUser.deleteMany({
        where: { campaignId: id },
      });

      await tx.role.deleteMany({
        where: { campaignId: id },
      });

      return tx.campaign.delete({
        where: { id },
      });
    });
  }

  async addMember(userId: string, campaignId: string, roleId: number) {
    return this.prisma.campaignUser.create({
      data: {
        userProfileId: userId,
        campaignId: campaignId,
        roleId: roleId,
      },
      include: {
        role: true,
        profile: true,
      },
    });
  }

  async upsertMember(userId: string, campaignId: string, roleId: number) {
    return this.prisma.campaignUser.upsert({
      where: { userProfileId: userId },
      create: {
        userProfileId: userId,
        campaignId: campaignId,
        roleId: roleId,
      },
      update: { roleId },
      include: {
        role: true,
        profile: true,
      },
    });
  }
}
