import { Injectable } from "@nestjs/common";
import { Prisma, PrismaService } from "../../../pwa-prisma/src";
import { ScopeType } from "../../../pwa-shared/src/types/org/roles/enums/scope.enum";

export interface BonusPresetCreatorContext {
  orgId: string;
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
        include: { team: { select: { orgId: true } } },
      });
      if (!teamUser) {
        throw new Error("User is not linked to any team");
      }
      return { orgId: teamUser.team.orgId, teamId: teamUser.teamId };
    }

    const organizationUser = await this.prisma.organizationUser.findUnique({
      where: { userProfileId },
      select: { orgId: true },
    });
    if (!organizationUser) {
      throw new Error("User is not linked to any organization");
    }
    return { orgId: organizationUser.orgId, teamId: null };
  }

  create(
    data: {
      name: string;
      gameType: string;
      assetSlots: Record<string, string | null>;
      config?: unknown;
      mainLocale?: string;
    },
    ownerId: string,
    ctx: { orgId: string; teamId?: string | null },
    contents?: { locale: string; isDefault?: boolean; bonus?: unknown }[],
  ) {
    return this.prisma.$transaction(async (tx) => {
      const preset = await tx.bonusPreset.create({
        data: {
          name: data.name,
          gameType: data.gameType,
          assetSlots: data.assetSlots as Prisma.InputJsonValue,
          config: (data.config ?? null) as Prisma.InputJsonValue,
          mainLocale: data.mainLocale ?? null,
          ownerId,
          orgId: ctx.orgId,
          ...(ctx.teamId ? { teamId: ctx.teamId } : {}),
        },
      });
      if (contents?.length) {
        await tx.bonusPresetContent.createMany({
          data: contents.map((c) => ({
            bonusPresetId: preset.id,
            locale: c.locale,
            isDefault: !!c.isDefault,
            bonus: (c.bonus ?? null) as Prisma.InputJsonValue,
          })),
        });
      }
      return tx.bonusPreset.findUniqueOrThrow({
        where: { id: preset.id },
        include: { contents: true },
      });
    });
  }

  findAll(where: Prisma.BonusPresetWhereInput) {
    return this.prisma.bonusPreset.findMany({
      where: { isDeleted: false, isTemplate: false, ...where },
      include: { contents: true },
      orderBy: { createdAt: "desc" },
    });
  }

  findCatalog() {
    return this.prisma.bonusPreset.findMany({
      where: { isTemplate: true, isDeleted: false },
      include: { contents: true },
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
      include: { contents: true },
    });
  }

  update(
    id: string,
    data: {
      name?: string;
      assetSlots?: Record<string, string | null>;
      config?: unknown;
      mainLocale?: string;
      contents?: { locale: string; isDefault?: boolean; bonus?: unknown }[];
    },
  ) {
    return this.prisma.$transaction(async (tx) => {
      // Length-checked, not just !== undefined: an empty list is what an
      // omitted field looks like on the wire, and wiping every locale must
      // never be something a caller can trigger by accident.
      if (data.contents?.length) {
        await tx.bonusPresetContent.deleteMany({
          where: { bonusPresetId: id },
        });
        await tx.bonusPresetContent.createMany({
          data: data.contents.map((c) => ({
            bonusPresetId: id,
            locale: c.locale,
            isDefault: !!c.isDefault,
            bonus: (c.bonus ?? null) as Prisma.InputJsonValue,
          })),
        });
      }
      await tx.bonusPreset.update({
        where: { id },
        data: {
          ...(data.name !== undefined && { name: data.name }),
          ...(data.assetSlots &&
            Object.keys(data.assetSlots).length > 0 && {
              assetSlots: data.assetSlots as Prisma.InputJsonValue,
            }),
          ...(data.config !== undefined && {
            config: (data.config ?? null) as Prisma.InputJsonValue,
          }),
          ...(data.mainLocale !== undefined && {
            mainLocale: data.mainLocale,
          }),
        },
      });
      return tx.bonusPreset.findUniqueOrThrow({
        where: { id },
        include: { contents: true },
      });
    });
  }

  delete(id: string) {
    return this.prisma.bonusPreset.delete({ where: { id } });
  }

  /** Full column copy except id/timestamps/name — service sets those. */
  duplicate(
    original: {
      gameType: string;
      assetSlots: Prisma.JsonValue;
      config: Prisma.JsonValue;
      mainLocale: string | null;
    },
    name: string,
    ownerId: string,
    ctx: { orgId: string; teamId?: string | null },
    contents: { locale: string; isDefault: boolean; bonus: Prisma.JsonValue }[],
  ) {
    return this.prisma.$transaction(async (tx) => {
      const preset = await tx.bonusPreset.create({
        data: {
          name,
          gameType: original.gameType,
          assetSlots: original.assetSlots as Prisma.InputJsonValue,
          config: original.config as Prisma.InputJsonValue,
          mainLocale: original.mainLocale,
          ownerId,
          orgId: ctx.orgId,
          ...(ctx.teamId ? { teamId: ctx.teamId } : {}),
        },
      });
      if (contents.length) {
        await tx.bonusPresetContent.createMany({
          data: contents.map((c) => ({
            bonusPresetId: preset.id,
            locale: c.locale,
            isDefault: c.isDefault,
            bonus: c.bonus as Prisma.InputJsonValue,
          })),
        });
      }
      return tx.bonusPreset.findUniqueOrThrow({
        where: { id: preset.id },
        include: { contents: true },
      });
    });
  }

  async findBoundHostnames(presetId: string): Promise<string[]> {
    const apps = await this.prisma.pwaApp.findMany({
      where: { bonusPresetId: presetId, isDeleted: false },
      include: { domains: { select: { hostname: true } } },
    });
    return apps
      .flatMap((a) => a.domains.map((d) => d.hostname))
      .filter(Boolean);
  }

  async countBoundApps(presetId: string): Promise<number> {
    return this.prisma.pwaApp.count({
      where: { bonusPresetId: presetId, isDeleted: false },
    });
  }
}
