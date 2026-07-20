import { Inject, Injectable, Logger, forwardRef } from "@nestjs/common";
import { RpcException } from "@nestjs/microservices";
import { status } from "@grpc/grpc-js";
import { TemplatesRepository } from "./templates.repository";
import {
  CreateAppDto,
  CreatePwaFromTemplateDto,
  CreateTemplateDto,
  CreateTemplateFromPwaDto,
  ResourceType,
  TemplateConfigDto,
  TemplateStatus,
  TemplatesFiltersQueryDto,
  UpdateTemplateDto,
} from "../../../pwa-shared/src";
import { UserPayload } from "../../../pwa-shared/src/types/auth/dto/user-payload.dto";
import {
  ScopeContext,
  buildScopeFilter,
  resolveScopeContext,
  scopeWhere,
} from "../../../pwa-shared/src/common/access/build-scope-filter";
import { PwaManagerCoreService } from "../core/pwa-manager.core.service";
import { PwaManagerRepository } from "../core/pwa-manager.repository";

@Injectable()
export class TemplatesCoreService {
  private readonly logger = new Logger(TemplatesCoreService.name);

  constructor(
    private readonly repo: TemplatesRepository,
    @Inject(forwardRef(() => PwaManagerCoreService))
    private readonly pwaCore: PwaManagerCoreService,
    @Inject(forwardRef(() => PwaManagerRepository))
    private readonly pwaRepo: PwaManagerRepository,
  ) {}

  async create(dto: CreateTemplateDto, user: UserPayload) {
    const ctx = await this.repo.resolveCreatorContext(user.id, user.scope);
    const template = await this.repo.create(
      {
        name: dto.name,
        status: dto.status,
        category: dto.config?.category ?? null,
        config: (dto.config ?? {}) as any,
      },
      user.id,
      ctx,
    );
    this.logger.log(`Template ${template.id} created by ${user.id}`);
    return this.map(template);
  }

  async findAll(filters: TemplatesFiltersQueryDto, user: UserPayload) {
    const scopeFilter = buildScopeFilter(user, ResourceType.TEMPLATES) as any;
    const { items, total } = await this.repo.findAll(filters ?? {}, scopeFilter);
    return { items: items.map((t) => this.map(t)), total };
  }

  async findOne(id: string, user: UserPayload) {
    const template = await this.repo.findOne(id, this.scopeFilterFor(user));
    if (!template) {
      throw new RpcException({
        code: status.NOT_FOUND,
        message: `Template ${id} not found`,
      });
    }
    return this.map(template);
  }

  async update(id: string, dto: UpdateTemplateDto, user: UserPayload) {
    const existing = await this.repo.findOne(id, this.scopeFilterFor(user));
    if (!existing) {
      throw new RpcException({
        code: status.NOT_FOUND,
        message: `Template ${id} not found`,
      });
    }
    const updated = await this.repo.update(id, {
      name: dto.name,
      status: dto.status,
      ...(dto.config !== undefined
        ? { config: dto.config as any, category: dto.config?.category ?? null }
        : {}),
    });
    return this.map(updated);
  }

  async remove(id: string, user: UserPayload) {
    const existing = await this.repo.findOne(id, this.scopeFilterFor(user));
    if (!existing) {
      throw new RpcException({
        code: status.NOT_FOUND,
        message: `Template ${id} not found`,
      });
    }
    await this.repo.softDelete(id);
    return { success: true };
  }

  /**
   * Snapshots an existing PWA's store listing into a reusable template.
   * The template belongs to the caller (not the source PWA's owner).
   */
  async createFromPwa(dto: CreateTemplateFromPwaDto, user: UserPayload) {
    const app = await this.pwaRepo.findOne(dto.pwaAppId);
    if (!app || app.isDeleted) {
      throw new RpcException({
        code: status.NOT_FOUND,
        message: `PWA ${dto.pwaAppId} not found`,
      });
    }
    // The caller must be allowed to see the source PWA under their PWA scope.
    this.assertAppInScope(app, resolveScopeContext(user, ResourceType.PWA));

    const config = this.snapshotConfig(app);
    const ctx = await this.repo.resolveCreatorContext(user.id, user.scope);
    const template = await this.repo.create(
      {
        name: dto.name,
        status: dto.status ?? TemplateStatus.Draft,
        category: app.category ?? null,
        config: config as any,
      },
      user.id,
      ctx,
    );
    this.logger.log(
      `Template ${template.id} snapshotted from PWA ${app.id} by ${user.id}`,
    );
    return this.map(template);
  }

  /**
   * Materializes a PwaApp from a template: the template supplies the listing,
   * the caller supplies only the per-PWA fields. Delegates to
   * PwaManagerCoreService.createApp so VAPID keys, campaign/team resolution,
   * child rows and the domain-bind outbox event all work exactly as for a
   * regular create.
   */
  async createPwaFromTemplate(dto: CreatePwaFromTemplateDto, user: UserPayload) {
    const template = await this.repo.findOne(
      dto.templateId,
      this.scopeFilterFor(user),
    );
    if (!template) {
      throw new RpcException({
        code: status.NOT_FOUND,
        message: `Template ${dto.templateId} not found`,
      });
    }

    const domain = await this.pwaRepo.findDomainById(dto.domainId);
    if (!domain) {
      throw new RpcException({
        code: status.NOT_FOUND,
        message: `Domain with ID "${dto.domainId}" not found`,
      });
    }

    const config = (template.config ?? {}) as unknown as TemplateConfigDto;
    const appDto = {
      ...config,
      domainId: dto.domainId,
      destinationUrl: dto.destinationUrl,
      productUrl: dto.productUrl,
      pushScenarioId: dto.pushScenarioId,
      cloakId: dto.cloakId,
      ...(dto.geos?.length ? { geos: dto.geos } : {}),
    } as unknown as CreateAppDto;

    this.logger.log(
      `Creating PWA from template ${template.id} on domain ${dto.domainId}`,
    );
    return this.pwaCore.createApp(appDto, user);
  }

  /**
   * The reusable listing part of an app: `mapToConfig` minus the per-PWA
   * fields (domainId, pushScenarioId, destinationUrl, productUrl) plus the
   * fields it omits (category/labels/lang), read off the app row.
   */
  private snapshotConfig(app: any): TemplateConfigDto {
    const {
      domainId: _domainId,
      pushScenarioId: _pushScenarioId,
      destinationUrl: _destinationUrl,
      productUrl: _productUrl,
      ...listing
    } = this.pwaCore.mapToConfig(app);

    return {
      ...listing,
      lang: app.mainLocale ?? undefined,
      category: app.category ?? undefined,
      categorySubtitle: app.categorySubtitle ?? undefined,
      reviewsCountLabel: app.reviewsCountLabel ?? undefined,
      installCountLabel: app.installCountLabel ?? undefined,
      appSizeLabel: app.appSizeLabel ?? undefined,
      ageLimitLabel: app.ageLimitLabel ?? undefined,
    } as TemplateConfigDto;
  }

  private scopeFilterFor(user: UserPayload) {
    return scopeWhere(resolveScopeContext(user, ResourceType.TEMPLATES)) as any;
  }

  /** In-memory mirror of scopeWhere for an already-loaded PwaApp row. */
  private assertAppInScope(app: any, ctx: ScopeContext) {
    // Building the WHERE would throw on level None — reuse that behavior.
    scopeWhere(ctx);
    const visible =
      ctx.level === "System" ||
      (ctx.level === "Organization" && app.campaignId === ctx.campaignId) ||
      (ctx.level === "Team" &&
        (app.teamId === ctx.teamId || app.ownerId === ctx.ownerId)) ||
      (ctx.level === "Own" && app.ownerId === ctx.ownerId);
    if (!visible) {
      throw new RpcException({
        code: status.NOT_FOUND,
        message: `PWA ${app.id} not found`,
      });
    }
  }

  private map(t: any) {
    return {
      id: t.id,
      name: t.name,
      status: t.status,
      category: t.category || "",
      campaignId: t.campaignId,
      teamId: t.teamId ?? undefined,
      ownerId: t.ownerId || "",
      ownerName:
        t.creatorCampaign?.profile?.username ||
        t.creatorTeam?.profile?.username ||
        "",
      config: t.config ?? {},
      createdAt: t.createdAt?.toISOString?.() ?? "",
      updatedAt: t.updatedAt?.toISOString?.() ?? "",
    };
  }
}
