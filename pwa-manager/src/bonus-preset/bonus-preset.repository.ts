import { Injectable } from "@nestjs/common";
import { Prisma, PrismaService } from "../../../pwa-prisma/src";
import { ScopeType } from "../../../pwa-shared/src/types/org/roles/enums/scope.enum";

export interface BonusPresetCreatorContext {
  campaignId: string;
  teamId: string | null;
}

@Injectable()
export class BonusPresetRepository {
  constructor(private readonly prisma: PrismaService) {}

  async resolveCreatorContext(
    userProfileId: string,
    scope: ScopeType,
  ): Promise<BonusPresetCreatorContext> {
    if (scope === ScopeType.TEAM) {
      const teamUser = await this.prisma.teamUser.findUnique({
        where: { userProfileId },
        include: { team: { select: { campaignId: true } } },
      });
      if (!teamUser) {
        throw new Error("User is not linked to any team");
      }
      return { campaignId: teamUser.team.campaignId, teamId: teamUser.teamId };
    }

    const campaignUser = await this.prisma.campaignUser.findUnique({
      where: { userProfileId },
      select: { campaignId: true },
    });
    if (!campaignUser) {
      throw new Error("User is not linked to any campaign");
    }
    return { campaignId: campaignUser.campaignId, teamId: null };
  }

  create(
    data: {
      name: string;
      gameType: string;
      assetSlots: Record<string, string | null>;
    },
    ownerId: string,
    ctx: { campaignId: string; teamId?: string | null },
  ) {
    return this.prisma.bonusPreset.create({
      data: {
        name: data.name,
        gameType: data.gameType,
        assetSlots: data.assetSlots as Prisma.InputJsonValue,
        ownerId,
        campaignId: ctx.campaignId,
        ...(ctx.teamId ? { teamId: ctx.teamId } : {}),
      },
    });
  }

  findAll(where: Prisma.BonusPresetWhereInput) {
    return this.prisma.bonusPreset.findMany({
      where: { isDeleted: false, ...where },
      orderBy: { createdAt: "desc" },
    });
  }

  findOne(id: string, scopeFilter?: Prisma.BonusPresetWhereInput) {
    return this.prisma.bonusPreset.findFirst({
      where: {
        id,
        isDeleted: false,
        ...(scopeFilter && Object.keys(scopeFilter).length
          ? { AND: [scopeFilter] }
          : {}),
      },
    });
  }

  update(
    id: string,
    data: { name?: string; assetSlots?: Record<string, string | null> },
  ) {
    return this.prisma.bonusPreset.update({
      where: { id },
      data: {
        ...(data.name !== undefined && { name: data.name }),
        ...(data.assetSlots !== undefined && {
          assetSlots: data.assetSlots as Prisma.InputJsonValue,
        }),
      },
    });
  }

  delete(id: string) {
    return this.prisma.bonusPreset.delete({ where: { id } });
  }

  /** Full column copy except id/timestamps/name — service sets those. */
  duplicate(
    original: { gameType: string; assetSlots: Prisma.JsonValue },
    name: string,
    ownerId: string,
    ctx: { campaignId: string; teamId?: string | null },
  ) {
    return this.prisma.bonusPreset.create({
      data: {
        name,
        gameType: original.gameType,
        assetSlots: original.assetSlots as Prisma.InputJsonValue,
        ownerId,
        campaignId: ctx.campaignId,
        ...(ctx.teamId ? { teamId: ctx.teamId } : {}),
      },
    });
  }

  /** Hostnames of every PwaApp bound to this preset — for cache invalidation (TODO #2, §5). */
  async findBoundHostnames(presetId: string): Promise<string[]> {
    const apps = await this.prisma.pwaApp.findMany({
      where: { bonusPresetId: presetId, isDeleted: false },
      include: { domains: { select: { hostname: true } } },
    });
    return apps
      .flatMap((a) => a.domains.map((d) => d.hostname))
      .filter(Boolean);
  }
}
