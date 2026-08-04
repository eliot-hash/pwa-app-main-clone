import { Injectable, Logger } from "@nestjs/common";
import { RpcException } from "@nestjs/microservices";
import { status } from "@grpc/grpc-js";
import { Prisma } from "../../../pwa-prisma/src";
import { SplitRepository } from "./split.repository";
import { RouterCacheInvalidator } from "../core/router-cache.invalidator";
import { CreateSplitDto, UpdateSplitDto } from "../../../pwa-shared/src";
import { UserPayload } from "../../../pwa-shared/src/types/auth/dto/user-payload.dto";
import { ScopeType } from "../../../pwa-shared/src/types/org/roles/enums/scope.enum";

@Injectable()
export class SplitCoreService {
  private readonly logger = new Logger(SplitCoreService.name);

  constructor(
    private readonly repo: SplitRepository,
    private readonly routerCache: RouterCacheInvalidator,
  ) {}

  // Splitting rewires which PWA a hostname serves, so every host whose binding
  // moved must lose its cached router config — the split domain itself and the
  // members' own domains alike.
  private async invalidateHosts(hosts: string[]) {
    for (const host of new Set(hosts)) {
      await this.routerCache.invalidateHost(host);
    }
  }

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

  // Validates the variants (exist, no dups, all in ONE organization) and returns
  // that organization id. The split's organization is derived from its member PWAs — the
  // client never sends orgId. When `expectOrganizationId` is given (e.g. a
  // CAMPAIGN-scope caller, or an existing split's organization on update) the
  // variants must belong to it.
  private async resolveVariantsOrganization(
    variants: { pwaId: string; weight: number }[],
    expectOrganizationId?: string,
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
    const organizations = [...new Set(apps.map((a) => a.orgId))];
    if (organizations.length !== 1) {
      throw new RpcException({
        code: status.INVALID_ARGUMENT,
        message: "All split PWAs must belong to the same organization",
      });
    }
    const orgId = organizations[0];
    if (expectOrganizationId && orgId !== expectOrganizationId) {
      throw new RpcException({
        code: status.PERMISSION_DENIED,
        message: "PWA(s) belong to another organization",
      });
    }
    return orgId;
  }

  async create(dto: CreateSplitDto & { ownerId?: string }, user?: UserPayload) {
    await this.assertDomainFree(dto.domainId);
    // orgId is derived from the member PWAs — never sent by the client.
    // CAMPAIGN-scope callers are confined to their own organization; SYSTEM is not.
    const scopeOrganization =
      user && user.scope !== ScopeType.SYSTEM ? user.orgId : undefined;
    const orgId = await this.resolveVariantsOrganization(
      dto.variants,
      scopeOrganization,
    );

    // Safety net for a create/create race on the same domain: both pass
    // assertDomainFree, the loser hits the domain_id unique — surface it as a
    // clean conflict instead of leaking the raw Prisma error to the client.
    const { split, touchedHosts } = await this.repo
      .create(dto, {
        orgId,
        ownerId: dto.ownerId || user?.id,
      })
      .catch((e) => {
        if (
          e instanceof Prisma.PrismaClientKnownRequestError &&
          e.code === "P2002"
        ) {
          throw new RpcException({
            code: status.ALREADY_EXISTS,
            message: "Domain is already used by another split",
          });
        }
        throw e;
      });
    await this.invalidateHosts(touchedHosts);
    this.logger.log(
      `Split ${split.id} created on domain ${split.domain.hostname} with ${split.items.length} variants`,
    );
    return this.map(split);
  }

  async findAll(filter: { orgId?: string; ownerId?: string }, user?: UserPayload) {
    // Non-SYSTEM callers are always scoped to their organization.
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
      // New variants must stay within the split's existing organization.
      await this.resolveVariantsOrganization(dto.variants, existing.orgId);
    }
    const { split, touchedHosts } = await this.repo.update(id, dto);
    await this.invalidateHosts(touchedHosts);
    return this.map(split);
  }

  async remove(id: string) {
    const existing = await this.repo.findOne(id);
    if (!existing) {
      throw new RpcException({
        code: status.NOT_FOUND,
        message: `Split ${id} not found`,
      });
    }
    const { touchedHosts } = await this.repo.softDelete(id);
    await this.invalidateHosts(touchedHosts);
    return { success: true };
  }

  private map(s: any) {
    return {
      id: s.id,
      name: s.name || "",
      domainId: s.domainId,
      domain: s.domain?.hostname || "",
      orgId: s.orgId,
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
