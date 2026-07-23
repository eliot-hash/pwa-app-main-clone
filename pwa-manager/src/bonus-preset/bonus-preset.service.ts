import { Injectable, Logger } from "@nestjs/common";
import { RpcException } from "@nestjs/microservices";
import { status } from "@grpc/grpc-js";
import { BonusPresetRepository } from "./bonus-preset.repository";
import {
  CreateBonusPresetDto,
  UpdateBonusPresetDto,
  GAME_TYPE_REGISTRY,
  isKnownGameType,
  buildScopeFilter,
  ResourceType,
} from "../../../pwa-shared/src";
import { UserPayload } from "../../../pwa-shared/src/types/auth/dto/user-payload.dto";
import { ScopeType } from "../../../pwa-shared/src/types/org/roles/enums/scope.enum";

@Injectable()
export class BonusPresetService {
  private readonly logger = new Logger(BonusPresetService.name);

  constructor(private readonly repo: BonusPresetRepository) {}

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

  async create(dto: CreateBonusPresetDto, user: UserPayload) {
    if (!isKnownGameType(dto.gameType)) {
      throw new RpcException({
        code: status.INVALID_ARGUMENT,
        message: `Unknown gameType "${dto.gameType}"`,
      });
    }
    this.assertAssetSlotKeysMatch(dto.gameType, dto.assetSlots ?? {});

    const ctx = await this.repo.resolveCreatorContext(user.id, user.scope);
    const preset = await this.repo.create(
      { name: dto.name, gameType: dto.gameType, assetSlots: dto.assetSlots },
      user.id,
      ctx,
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

    const updated = await this.repo.update(id, {
      name: dto.name,
      assetSlots: dto.assetSlots,
    });
    return this.map(updated);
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

    await this.repo.delete(id);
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
      { gameType: original.gameType, assetSlots: original.assetSlots },
      `${original.name} (Copy)`,
      user.id,
      { campaignId: ctx.campaignId, teamId },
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
      createdAt: p.createdAt?.toISOString?.() ?? "",
      updatedAt: p.updatedAt?.toISOString?.() ?? "",
    };
  }
}
