import { Injectable, Logger } from "@nestjs/common";
import { RpcException } from "@nestjs/microservices";
import { status } from "@grpc/grpc-js";
import { PushSplitRepository } from "./push-split.repository";
import {
  CreatePushSplitDto,
  UpdatePushSplitDto,
} from "../../../pwa-shared/src";
import { UserPayload } from "../../../pwa-shared/src/types/auth/dto/user-payload.dto";
import { ScopeType } from "../../../pwa-shared/src/types/org/roles/enums/scope.enum";

@Injectable()
export class PushSplitService {
  private readonly logger = new Logger(PushSplitService.name);

  constructor(private readonly repo: PushSplitRepository) {}

  // Resolves the PWA the split attaches to, enforcing org scope, and rejects a
  // second split on the same PWA (one push split per PWA).
  private async assertPwaFree(pwaAppId: string, expectOrgId?: string) {
    const pwa = await this.repo.findPwa(pwaAppId);
    if (!pwa) {
      throw new RpcException({
        code: status.NOT_FOUND,
        message: `PWA ${pwaAppId} not found`,
      });
    }
    if (expectOrgId && pwa.orgId !== expectOrgId) {
      throw new RpcException({
        code: status.PERMISSION_DENIED,
        message: "PWA belongs to another organization",
      });
    }
    if (pwa.pushSplit && !pwa.pushSplit.isDeleted) {
      throw new RpcException({
        code: status.ALREADY_EXISTS,
        message: "PWA already has a push split",
      });
    }
    return pwa;
  }

  // Validates the scenario sets exist, no dups, and stay within `orgId`.
  private async validateVariants(
    variants: { scenarioSetId: string; weight: number }[],
    orgId: string,
  ) {
    const ids = variants.map((v) => v.scenarioSetId);
    if (new Set(ids).size !== ids.length) {
      throw new RpcException({
        code: status.INVALID_ARGUMENT,
        message: "Duplicate scenarioSetId in split variants",
      });
    }
    const sets = await this.repo.findScenarioSets(ids);
    const found = new Set(sets.map((s) => s.id));
    const missing = ids.filter((id) => !found.has(id));
    if (missing.length) {
      throw new RpcException({
        code: status.NOT_FOUND,
        message: `Scenario set(s) not found: ${missing.join(", ")}`,
      });
    }
    const foreign = sets.filter((s) => s.orgId && s.orgId !== orgId);
    if (foreign.length) {
      throw new RpcException({
        code: status.PERMISSION_DENIED,
        message: "Scenario set(s) belong to another organization",
      });
    }
  }

  async create(
    dto: CreatePushSplitDto & { ownerId?: string },
    user?: UserPayload,
  ) {
    const scopeOrg =
      user && user.scope !== ScopeType.SYSTEM ? user.orgId : undefined;
    const pwa = await this.assertPwaFree(dto.pwaAppId, scopeOrg);
    await this.validateVariants(dto.variants, pwa.orgId);

    const split = await this.repo.create(dto, {
      orgId: pwa.orgId,
      ownerId: dto.ownerId || user?.id,
    });
    this.logger.log(
      `Push split ${split.id} created on PWA ${dto.pwaAppId} with ${split.items.length} variants`,
    );
    return this.map(split);
  }

  async findAll(
    filter: { orgId?: string; ownerId?: string },
    user?: UserPayload,
  ) {
    const orgId =
      user && user.scope !== ScopeType.SYSTEM
        ? user.orgId
        : filter.orgId || undefined;
    const items = await this.repo.findAll({
      ...(orgId ? { orgId } : {}),
      ...(filter.ownerId ? { ownerId: filter.ownerId } : {}),
    });
    return { items: items.map((s) => this.map(s)), total: items.length };
  }

  async findOne(id: string) {
    const split = await this.repo.findOne(id);
    if (!split) {
      throw new RpcException({
        code: status.NOT_FOUND,
        message: `Push split ${id} not found`,
      });
    }
    return this.map(split);
  }

  async update(id: string, dto: UpdatePushSplitDto) {
    const existing = await this.repo.findOne(id);
    if (!existing) {
      throw new RpcException({
        code: status.NOT_FOUND,
        message: `Push split ${id} not found`,
      });
    }
    if (dto.pwaAppId && dto.pwaAppId !== existing.pwaAppId) {
      await this.assertPwaFree(dto.pwaAppId, existing.orgId);
    }
    if (dto.variants?.length) {
      await this.validateVariants(dto.variants, existing.orgId);
    }
    return this.map(await this.repo.update(id, dto));
  }

  async remove(id: string) {
    const existing = await this.repo.findOne(id);
    if (!existing) {
      throw new RpcException({
        code: status.NOT_FOUND,
        message: `Push split ${id} not found`,
      });
    }
    await this.repo.softDelete(id);
    return { success: true };
  }

  private map(s: any) {
    return {
      id: s.id,
      name: s.name || "",
      pwaAppId: s.pwaAppId,
      pwaName: s.pwaApp?.name || "",
      orgId: s.orgId,
      ownerId: s.ownerId || "",
      variants: (s.items ?? []).map((i: any) => ({
        scenarioSetId: i.scenarioSetId,
        weight: i.weight,
        scenarioName: i.scenarioSet?.name || "",
      })),
      createdAt: s.createdAt?.toISOString?.() ?? "",
      updatedAt: s.updatedAt?.toISOString?.() ?? "",
    };
  }
}
