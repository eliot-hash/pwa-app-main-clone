import { Injectable, Logger } from "@nestjs/common";
import { RpcException } from "@nestjs/microservices";
import { status } from "@grpc/grpc-js";
import { BonusPresetRepository } from "./bonus-preset.repository";
import {
  CreateBonusPresetDto,
  UpdateBonusPresetDto,
  BonusPresetContentDto,
  GAME_TYPE_REGISTRY,
  GameTypeDefinition,
  isKnownGameType,
  buildScopeFilter,
  buildZodSchemaFromFieldDefs,
  ResourceType,
} from "../../../pwa-shared/src";
import { UserPayload } from "../../../pwa-shared/src/types/auth/dto/user-payload.dto";
import { ScopeType } from "../../../pwa-shared/src/types/org/roles/enums/scope.enum";
import { RouterCacheInvalidator } from "../core/router-cache.invalidator";

@Injectable()
export class BonusPresetService {
  private readonly logger = new Logger(BonusPresetService.name);

  constructor(
    private readonly repo: BonusPresetRepository,
    private readonly routerCache: RouterCacheInvalidator,
  ) {}

  /** Keys must match GAME_TYPE_REGISTRY[gameType].assetSlots exactly — no extra, no missing. */
  private assertAssetSlotKeysMatch(
    gameType: string,
    assetSlots: Record<string, unknown>,
  ) {
    const allowed = new Set(GAME_TYPE_REGISTRY[gameType].assetSlots);
    const given = new Set(Object.keys(assetSlots ?? {}));
    const extra = [...given].filter((k) => !allowed.has(k));
    const missing = [...allowed].filter((k) => !given.has(k));
    if (extra.length || missing.length) {
      throw new RpcException({
        code: status.INVALID_ARGUMENT,
        message: `assetSlots keys must match GAME_TYPE_REGISTRY["${gameType}"].assetSlots exactly. Extra: [${extra.join(", ")}], missing: [${missing.join(", ")}]`,
      });
    }
  }

  /** `config` = mechanics, validated against GAME_TYPE_REGISTRY[gameType].specificSchema. */
  private assertConfigValid(gameTypeDef: GameTypeDefinition, config: unknown) {
    const result = buildZodSchemaFromFieldDefs(
      gameTypeDef.specificSchema,
    ).safeParse(config);
    if (!result.success) {
      throw new RpcException({
        code: status.INVALID_ARGUMENT,
        message: `Invalid config: ${result.errors
          .map((e) => `${e.path}: ${e.message}`)
          .join("; ")}`,
      });
    }
  }

  private assertContentsValid(
    gameTypeDef: GameTypeDefinition,
    contents: BonusPresetContentDto[],
  ): string {
    const defaults = contents.filter((c) => c.isDefault);
    if (defaults.length !== 1) {
      throw new RpcException({
        code: status.INVALID_ARGUMENT,
        message: `contents must have exactly one isDefault:true entry (got ${defaults.length})`,
      });
    }
    for (const c of contents) {
      const result = buildZodSchemaFromFieldDefs(
        gameTypeDef.specificContentSchema,
      ).safeParse(c.bonus);
      if (!result.success) {
        throw new RpcException({
          code: status.INVALID_ARGUMENT,
          message: `Invalid contents["${c.locale}"].bonus: ${result.errors
            .map((e) => `${e.path}: ${e.message}`)
            .join("; ")}`,
        });
      }
    }
    return defaults[0].locale;
  }

  async create(dto: CreateBonusPresetDto, user: UserPayload) {
    if (!isKnownGameType(dto.gameType)) {
      throw new RpcException({
        code: status.INVALID_ARGUMENT,
        message: `Unknown gameType "${dto.gameType}"`,
      });
    }
    this.assertAssetSlotKeysMatch(dto.gameType, dto.assetSlots ?? {});

    const gameTypeDef = GAME_TYPE_REGISTRY[dto.gameType];
    if (dto.config !== undefined) {
      this.assertConfigValid(gameTypeDef, dto.config);
    }
    let mainLocale: string | undefined;
    if (dto.contents !== undefined) {
      mainLocale = this.assertContentsValid(gameTypeDef, dto.contents);
    }

    const ctx = await this.repo.resolveCreatorContext(user.id, user.scope);
    const preset = await this.repo.create(
      {
        name: dto.name,
        gameType: dto.gameType,
        assetSlots: dto.assetSlots,
        config: dto.config,
        mainLocale,
      },
      user.id,
      ctx,
      dto.contents,
    );
    this.logger.log(`BonusPreset ${preset.id} (${dto.gameType}) created`);
    return this.map(preset);
  }

  async findAll(
    filter: { campaignId?: string; ownerId?: string },
    user: UserPayload,
  ) {
    const where: Record<string, unknown> = {
      ...buildScopeFilter(user, ResourceType.PWA),
    };
    // SYSTEM scope's buildScopeFilter is unconstrained ({}) — an explicit
    // campaignId query param still narrows it, same as PwaManagerRepository.findAll.
    if (filter.campaignId && user.scope === ScopeType.SYSTEM) {
      where.campaignId = filter.campaignId;
    }
    if (filter.ownerId) {
      where.ownerId = filter.ownerId;
    }
    const items = await this.repo.findAll(where as any);
    return { items: items.map((p) => this.map(p)), total: items.length };
  }

  async findCatalog() {
    const items = await this.repo.findCatalog();
    return { items: items.map((p) => this.map(p)), total: items.length };
  }

  async findOne(id: string, user: UserPayload) {
    const preset = await this.repo.findOne(
      id,
      buildScopeFilter(user, ResourceType.PWA) as any,
    );
    if (!preset) {
      throw new RpcException({
        code: status.NOT_FOUND,
        message: `BonusPreset ${id} not found`,
      });
    }
    return this.map(preset);
  }

  async update(id: string, dto: UpdateBonusPresetDto, user: UserPayload) {
    const existing = await this.repo.findOne(
      id,
      buildScopeFilter(user, ResourceType.PWA) as any,
    );
    if (!existing) {
      throw new RpcException({
        code: status.NOT_FOUND,
        message: `BonusPreset ${id} not found`,
      });
    }
    if (dto.assetSlots) {
      // gameType is immutable — validate the new slots against the EXISTING gameType.
      this.assertAssetSlotKeysMatch(existing.gameType, dto.assetSlots);
    }

    const gameTypeDef = GAME_TYPE_REGISTRY[existing.gameType];
    if (dto.config !== undefined) {
      this.assertConfigValid(gameTypeDef, dto.config);
    }
    let mainLocale: string | undefined;
    if (dto.contents !== undefined) {
      mainLocale = this.assertContentsValid(gameTypeDef, dto.contents);
    }

    const updated = await this.repo.update(id, {
      name: dto.name,
      assetSlots: dto.assetSlots,
      config: dto.config,
      mainLocale,
      contents: dto.contents,
    });

    // A preset can be shared by N PwaApp within the campaign — updating it
    // (mechanics/content/design, all edited together here) must refresh the
    // router cache for every hostname bound to it, not just the actor's own.
    const hostnames = new Set(await this.repo.findBoundHostnames(id));
    await Promise.all(
      [...hostnames].map((hostname) =>
        this.routerCache.invalidateHost(hostname),
      ),
    );

    return this.map(updated);
  }

  async countBoundApps(id: string, user: UserPayload) {
    const existing = await this.repo.findOne(
      id,
      buildScopeFilter(user, ResourceType.PWA) as any,
    );
    if (!existing) {
      throw new RpcException({
        code: status.NOT_FOUND,
        message: `BonusPreset ${id} not found`,
      });
    }
    const count = await this.repo.countBoundApps(id);
    return { count };
  }

  async remove(id: string, user: UserPayload) {
    const existing = await this.repo.findOne(
      id,
      buildScopeFilter(user, ResourceType.PWA) as any,
    );
    if (!existing) {
      throw new RpcException({
        code: status.NOT_FOUND,
        message: `BonusPreset ${id} not found`,
      });
    }

    const hostnames = new Set(await this.repo.findBoundHostnames(id));

    await this.repo.delete(id);

    await Promise.all(
      [...hostnames].map((hostname) =>
        this.routerCache.invalidateHost(hostname),
      ),
    );

    return { success: true };
  }

  async duplicate(id: string, user: UserPayload) {
    const original = await this.repo.findOne(
      id,
      buildScopeFilter(user, ResourceType.PWA) as any,
    );
    if (!original) {
      throw new RpcException({
        code: status.NOT_FOUND,
        message: `BonusPreset ${id} not found`,
      });
    }

    const ctx = await this.repo.resolveCreatorContext(user.id, user.scope);
    const teamId = ctx.teamId ?? original.teamId ?? null;
    const copy = await this.repo.duplicate(
      {
        gameType: original.gameType,
        assetSlots: original.assetSlots,
        config: original.config,
        mainLocale: original.mainLocale,
      },
      `${original.name} (Copy)`,
      user.id,
      { campaignId: ctx.campaignId, teamId },
      (original.contents ?? []).map((c: any) => ({
        locale: c.locale,
        isDefault: !!c.isDefault,
        bonus: c.bonus,
      })),
    );
    return this.map(copy);
  }

  private map(p: any) {
    const assetSlots: Record<string, string> = {};
    for (const [k, v] of Object.entries(
      (p.assetSlots ?? {}) as Record<string, unknown>,
    )) {
      assetSlots[k] = typeof v === "string" ? v : "";
    }
    return {
      id: p.id,
      name: p.name,
      gameType: p.gameType,
      campaignId: p.campaignId,
      teamId: p.teamId ?? undefined,
      ownerId: p.ownerId ?? undefined,
      assetSlots,
      config: p.config != null ? JSON.stringify(p.config) : undefined,
      contents: (p.contents ?? []).map((c: any) => ({
        locale: c.locale,
        isDefault: !!c.isDefault,
        bonus: c.bonus != null ? JSON.stringify(c.bonus) : "",
      })),
      createdAt: p.createdAt?.toISOString?.() ?? "",
      updatedAt: p.updatedAt?.toISOString?.() ?? "",
    };
  }
}
