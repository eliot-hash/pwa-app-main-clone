import { Injectable, Logger } from "@nestjs/common";
import { RpcException } from "@nestjs/microservices";
import { status } from "@grpc/grpc-js";
import { SplitRepository } from "./split.repository";
import { CreateSplitDto, UpdateSplitDto } from "../../../pwa-shared/src";
import { UserPayload } from "../../../pwa-shared/src/types/auth/dto/user-payload.dto";
import { ScopeType } from "../../../pwa-shared/src/types/org/roles/enums/scope.enum";

@Injectable()
export class SplitCoreService {
  private readonly logger = new Logger(SplitCoreService.name);

  constructor(private readonly repo: SplitRepository) {}

  private async assertDomainFree(domainId: string, excludeSplitId?: string) {
    const domain = await this.repo.findDomain(domainId);
    if (!domain) {
      throw new RpcException({
        code: status.NOT_FOUND,
        message: `Domain ${domainId} not found`,
      });
    }
    if (domain.pwaAppId) {
      throw new RpcException({
        code: status.FAILED_PRECONDITION,
        message: "Domain is already bound to a PWA — unbind it first",
      });
    }
    if (
      domain.pwaSplit &&
      !domain.pwaSplit.isDeleted &&
      domain.pwaSplit.id !== excludeSplitId
    ) {
      throw new RpcException({
        code: status.ALREADY_EXISTS,
        message: "Domain is already used by another split",
      });
    }
    return domain;
  }

  // Validates the variants (exist, no dups, all in ONE campaign) and returns
  // that campaign id. The split's campaign is derived from its member PWAs — the
  // client never sends campaignId. When `expectCampaignId` is given (e.g. a
  // CAMPAIGN-scope caller, or an existing split's campaign on update) the
  // variants must belong to it.
  private async resolveVariantsCampaign(
    variants: { pwaId: string; weight: number }[],
    expectCampaignId?: string,
  ): Promise<string> {
    const ids = variants.map((v) => v.pwaId);
    if (new Set(ids).size !== ids.length) {
      throw new RpcException({
        code: status.INVALID_ARGUMENT,
        message: "Duplicate pwaId in split variants",
      });
    }
    const apps = await this.repo.findApps(ids);
    const found = new Set(apps.map((a) => a.id));
    const missing = ids.filter((id) => !found.has(id));
    if (missing.length) {
      throw new RpcException({
        code: status.NOT_FOUND,
        message: `PWA(s) not found: ${missing.join(", ")}`,
      });
    }
    const campaigns = [...new Set(apps.map((a) => a.campaignId))];
    if (campaigns.length !== 1) {
      throw new RpcException({
        code: status.INVALID_ARGUMENT,
        message: "All split PWAs must belong to the same campaign",
      });
    }
    const campaignId = campaigns[0];
    if (expectCampaignId && campaignId !== expectCampaignId) {
      throw new RpcException({
        code: status.PERMISSION_DENIED,
        message: "PWA(s) belong to another campaign",
      });
    }
    return campaignId;
  }

  async create(dto: CreateSplitDto & { ownerId?: string }, user?: UserPayload) {
    await this.assertDomainFree(dto.domainId);
    // campaignId is derived from the member PWAs — never sent by the client.
    // CAMPAIGN-scope callers are confined to their own campaign; SYSTEM is not.
    const scopeCampaign =
      user && user.scope !== ScopeType.SYSTEM ? user.campaignId : undefined;
    const campaignId = await this.resolveVariantsCampaign(
      dto.variants,
      scopeCampaign,
    );

    const split = await this.repo.create(dto, {
      campaignId,
      ownerId: dto.ownerId || user?.id,
    });
    this.logger.log(
      `Split ${split.id} created on domain ${split.domain.hostname} with ${split.items.length} variants`,
    );
    return this.map(split);
  }

  async findAll(filter: { campaignId?: string; ownerId?: string }, user?: UserPayload) {
    // Non-SYSTEM callers are always scoped to their campaign.
    const campaignId =
      user && user.scope !== ScopeType.SYSTEM
        ? user.campaignId
        : filter.campaignId || undefined;
    const items = await this.repo.findAll({
      ...(campaignId ? { campaignId } : {}),
      ...(filter.ownerId ? { ownerId: filter.ownerId } : {}),
    });
    return { items: items.map((s) => this.map(s)), total: items.length };
  }

  async findOne(id: string) {
    const split = await this.repo.findOne(id);
    if (!split) {
      throw new RpcException({
        code: status.NOT_FOUND,
        message: `Split ${id} not found`,
      });
    }
    return this.map(split);
  }

  async update(id: string, dto: UpdateSplitDto) {
    const existing = await this.repo.findOne(id);
    if (!existing) {
      throw new RpcException({
        code: status.NOT_FOUND,
        message: `Split ${id} not found`,
      });
    }
    if (dto.domainId && dto.domainId !== existing.domainId) {
      await this.assertDomainFree(dto.domainId, id);
    }
    if (dto.variants?.length) {
      // New variants must stay within the split's existing campaign.
      await this.resolveVariantsCampaign(dto.variants, existing.campaignId);
    }
    return this.map(await this.repo.update(id, dto));
  }

  async remove(id: string) {
    const existing = await this.repo.findOne(id);
    if (!existing) {
      throw new RpcException({
        code: status.NOT_FOUND,
        message: `Split ${id} not found`,
      });
    }
    await this.repo.softDelete(id);
    return { success: true };
  }

  private map(s: any) {
    return {
      id: s.id,
      name: s.name || "",
      domainId: s.domainId,
      domain: s.domain?.hostname || "",
      campaignId: s.campaignId,
      ownerId: s.ownerId || "",
      variants: (s.items ?? []).map((i: any) => ({
        pwaId: i.pwaAppId,
        weight: i.weight,
        pwaName: i.pwaApp?.name || "",
      })),
      createdAt: s.createdAt?.toISOString?.() ?? "",
      updatedAt: s.updatedAt?.toISOString?.() ?? "",
    };
  }
}
