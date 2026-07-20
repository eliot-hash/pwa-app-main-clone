import { Injectable } from "@nestjs/common";
import { PrismaService, Prisma } from "../../../pwa-prisma/src";
import {
  TemplatesFiltersQueryDto,
  TemplateStatus,
} from "../../../pwa-shared/src";
import { ScopeType } from "../../../pwa-shared/src/types/org/roles/enums/scope.enum";

const templateInclude = {
  campaign: { select: { id: true, name: true } },
  team: { select: { id: true, name: true } },
  creatorCampaign: {
    select: {
      id: true,
      userProfileId: true,
      profile: { select: { username: true } },
    },
  },
  creatorTeam: {
    select: {
      id: true,
      userProfileId: true,
      profile: { select: { username: true } },
    },
  },
} satisfies Prisma.PwaTemplateInclude;

export type PwaTemplateWithRelations = Prisma.PwaTemplateGetPayload<{
  include: typeof templateInclude;
}>;

export interface TemplateCreatorContext {
  campaignId: string;
  teamId: string | null;
  campaignUserId: string | null;
  teamUserId: string | null;
}

@Injectable()
export class TemplatesRepository {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Resolves the campaign/team the template belongs to from its creator —
   * the same resolution `PwaManagerRepository.createApp` performs for apps.
   */
  async resolveCreatorContext(
    userProfileId: string,
    scope: ScopeType,
  ): Promise<TemplateCreatorContext> {
    if (scope === ScopeType.TEAM) {
      const teamUser = await this.prisma.teamUser.findUnique({
        where: { userProfileId },
        include: { team: { select: { campaignId: true } } },
      });
      if (!teamUser) {
        throw new Error("User is not linked to any team");
      }
      return {
        campaignId: teamUser.team.campaignId,
        teamId: teamUser.teamId,
        campaignUserId: null,
        teamUserId: teamUser.id,
      };
    }

    const campaignUser = await this.prisma.campaignUser.findUnique({
      where: { userProfileId },
      select: { campaignId: true, id: true },
    });
    if (!campaignUser) {
      throw new Error("User is not linked to any campaign");
    }
    return {
      campaignId: campaignUser.campaignId,
      teamId: null,
      campaignUserId: campaignUser.id,
      teamUserId: null,
    };
  }

  create(
    data: {
      name: string;
      status?: TemplateStatus;
      category?: string | null;
      config: Prisma.InputJsonValue;
    },
    ownerId: string,
    ctx: TemplateCreatorContext,
  ) {
    return this.prisma.pwaTemplate.create({
      data: {
        name: data.name,
        status: (data.status ?? TemplateStatus.Draft) as any,
        category: data.category ?? null,
        config: data.config,
        ownerId,
        campaignId: ctx.campaignId,
        ...(ctx.teamId ? { teamId: ctx.teamId } : {}),
        ...(ctx.campaignUserId
          ? { createdByCampaignUserId: ctx.campaignUserId }
          : {}),
        ...(ctx.teamUserId ? { createdByTeamUserId: ctx.teamUserId } : {}),
      },
      include: templateInclude,
    });
  }

  async findAll(
    filters: TemplatesFiltersQueryDto,
    scopeFilter: Prisma.PwaTemplateWhereInput,
  ) {
    const { limit = 50, offset = 0 } = filters;

    const where: Prisma.PwaTemplateWhereInput = {
      isDeleted: false,
      ...(filters.status ? { status: filters.status as any } : {}),
      ...(filters.category ? { category: filters.category } : {}),
      ...(filters.search
        ? { name: { contains: filters.search, mode: "insensitive" } }
        : {}),
      ...(Object.keys(scopeFilter).length ? { AND: [scopeFilter] } : {}),
    };

    const [items, total] = await this.prisma.$transaction([
      this.prisma.pwaTemplate.findMany({
        where,
        take: Number(limit),
        skip: Number(offset),
        orderBy: { createdAt: "desc" },
        include: templateInclude,
      }),
      this.prisma.pwaTemplate.count({ where }),
    ]);
    return { items, total };
  }

  /** Scope is merged into the WHERE so out-of-scope ids read as "not found". */
  findOne(id: string, scopeFilter?: Prisma.PwaTemplateWhereInput) {
    return this.prisma.pwaTemplate.findFirst({
      where: {
        id,
        isDeleted: false,
        ...(scopeFilter && Object.keys(scopeFilter).length
          ? { AND: [scopeFilter] }
          : {}),
      },
      include: templateInclude,
    });
  }

  update(
    id: string,
    data: {
      name?: string;
      status?: TemplateStatus;
      category?: string | null;
      config?: Prisma.InputJsonValue;
    },
  ) {
    return this.prisma.pwaTemplate.update({
      where: { id },
      data: {
        ...(data.name !== undefined && { name: data.name }),
        ...(data.status !== undefined && { status: data.status as any }),
        ...(data.category !== undefined && { category: data.category }),
        ...(data.config !== undefined && { config: data.config }),
      },
      include: templateInclude,
    });
  }

  softDelete(id: string) {
    return this.prisma.pwaTemplate.update({
      where: { id },
      data: { isDeleted: true },
    });
  }
}
