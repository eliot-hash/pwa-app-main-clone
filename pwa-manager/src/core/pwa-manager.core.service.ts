import {
  Injectable,
  Logger,
  NotFoundException,
  Inject,
  forwardRef,
} from "@nestjs/common";
import { RpcException } from "@nestjs/microservices";
import { status } from "@grpc/grpc-js";
import * as webpush from "web-push";
import { PwaManagerRepository } from "./pwa-manager.repository";
import {
  CreateAppDto,
  UpdateAppDto,
  PaginationQueryDto,
  PwaAppFiltersQueryDto,
  GAME_TYPE_REGISTRY,
  buildZodSchemaFromFieldDefs,
  validateAssetSlotKeys,
} from "../../../pwa-shared/src";
import { PwaSagaOrchestrator } from "./pwa-saga.orchestrator";
import { RouterCacheInvalidator } from "./router-cache.invalidator";
import { UserPayload } from "../../../pwa-shared/src/types/auth/dto/user-payload.dto";
import { ScopeType } from "../../../pwa-shared/src/types/org/roles/enums/scope.enum";

@Injectable()
export class PwaManagerCoreService {
  private readonly logger = new Logger(PwaManagerCoreService.name);

  constructor(
    private readonly repo: PwaManagerRepository,
    @Inject(forwardRef(() => PwaSagaOrchestrator))
    private readonly sagaOrchestrator: PwaSagaOrchestrator,
    private readonly routerCache: RouterCacheInvalidator,
  ) {}

  async createApp(data: CreateAppDto, user: UserPayload) {
    if (!data.domainId?.trim()) {
      throw new RpcException({
        code: status.INVALID_ARGUMENT,
        message: "domainId is required",
      });
    }

    this.logger.log(`Creating PWA app record: ${data.name}`);

    const vapidKeys = webpush.generateVAPIDKeys();

    const pwaApp = await this.repo.createApp(
      {
        ...data,
        ownerId: user.id,
        vapidPublicKey: vapidKeys.publicKey,
        vapidPrivateKey: vapidKeys.privateKey,
        vapidSubject: `mailto:admin@flexpwa.com`,
      } as any,
      user.scope,
    );

    // Kafka emit is NOT called here — an OutboxEvent was written atomically
    // inside repo.createApp()'s transaction. OutboxPollerWorker will pick it up
    // and publish domain.bind.requested to Kafka within ~1 second.

    // app.domains[] is empty at creation time (saga hasn't bound the domain yet).
    // Fetch hostname directly so the response is immediately useful to the client.
    const domain = await this.repo.findDomainById(data.domainId);
    const base = this.mapToResponse(pwaApp);
    return {
      ...base,
      domainId: domain?.id || data.domainId || "",
      domain: domain?.hostname || "",
      buildUrl: this.buildPwaUrl(domain?.hostname || "", pwaApp),
    };
  }

  /**
   * Full copy of an existing PWA onto a new domain. Reuses createApp so the
   * clone gets everything a regular create gets: fresh VAPID keys, DRAFT
   * status, org/team resolution for the caller, and the domain-bind saga via
   * the outbox event. Copies content (all locales + comments), tags, terms,
   * events profile, pixel bindings, cloak/push config references, and the
   * store-card fields. NOT copied (by design): sessions, event logs, push
   * subscribers, versions — those belong to the source app's life.
   */
  async cloneApp(
    data: { id: string; domainId: string; name?: string },
    user: UserPayload,
  ) {
    if (!data.domainId?.trim()) {
      throw new RpcException({
        code: status.INVALID_ARGUMENT,
        message: "domainId is required",
      });
    }

    const source = await this.repo.findOne(data.id);
    if (!source) {
      throw new RpcException({
        code: status.NOT_FOUND,
        message: `App with ID ${data.id} not found`,
      });
    }

    const targetDomain = await this.repo.findDomainById(data.domainId);
    if (!targetDomain) {
      throw new RpcException({
        code: status.NOT_FOUND,
        message: `Domain with ID "${data.domainId}" not found`,
      });
    }
    if (targetDomain.pwaAppId) {
      throw new RpcException({
        code: status.ALREADY_EXISTS,
        message: "Domain is already bound to another app",
      });
    }

    // Per-locale content straight from the source rows (keeps comment dates,
    // which mapContentsToTranslations drops for the panel round-trip).
    const translations = (source.contents ?? []).map((c: any) => ({
      language: c.locale || "",
      isDefault: !!c.isDefault,
      name: c.title || "",
      description: c.description || undefined,
      author: c.author || undefined,
      adsText: c.adsText || undefined,
      iconUrl: c.iconUrl || undefined,
      galleryUrls: c.galleryUrls || [],
      comments: (c.comments ?? []).map((m: any, i: number) => ({
        author: m.author,
        text: m.text,
        rating: m.rating != null ? Number(m.rating) : undefined,
        date: m.date ?? undefined,
        order: m.order ?? i,
      })),
    }));

    const cloneDto = {
      name: data.name?.trim() || source.name,
      lang: source.mainLocale || "en",
      domainId: data.domainId,
      destinationUrl: source.destinationUrl || "",
      productUrl: source.productUrl || undefined,
      translations,
      rating: source.rating != null ? Number(source.rating) : undefined,
      category: source.category ?? undefined,
      categorySubtitle: source.categorySubtitle ?? undefined,
      installCount: source.installCount ?? undefined,
      installCountLabel: source.installCountLabel ?? undefined,
      reviewsCount: source.reviewsCount ?? undefined,
      reviewsCountLabel: source.reviewsCountLabel ?? undefined,
      appSize: source.appSize ?? undefined,
      appSizeLabel: source.appSizeLabel ?? undefined,
      ageLimit: source.ageLimit ?? undefined,
      ageLimitLabel: source.ageLimitLabel ?? undefined,
      verified: source.verified ?? false,
      geos: source.geos || [],
      tags: (source.tags ?? []).map((t: any) => ({ text: t.text })),
      terms: (source.terms ?? []).map((t: any) => ({ text: t.text })),
      events: this.mapProfileToEvents(source.eventsProfile),
      cloakId: source.cloakId || undefined,
      cloakConfigId: source.cloakConfigId || undefined,
      pushScenarioId: source.pushConfigId || undefined,
      commentGenerationN: source.commentGenerationN ?? undefined,
      commentGenerationRating: source.commentGenerationRating ?? undefined,
      commentGenerationPrompt: source.commentGenerationPrompt ?? undefined,
      // Internal pixel-token uuids resolve as-is in resolvePixelTokenIds.
      pixelIds: (source.pixels ?? []).map((p: any) => p.pixelTokenId),
    } as unknown as CreateAppDto;

    this.logger.log(
      `Cloning PWA ${data.id} → domain ${data.domainId} (${targetDomain.hostname})`,
    );
    return this.createApp(cloneDto, user);
  }

  async findOne(id: string) {
    const app = await this.repo.findOne(id);
    if (!app) throw new NotFoundException(`App with ID ${id} not found`);
    return this.mapToResponse(app);
  }

  async getStatuses(ids: string[]) {
    const apps = await this.repo.findManyByIds(ids);
    return {
      items: apps.map((app) => ({ id: app.id, status: app.status })),
    };
  }

  async getAllApps(
    pagination: PaginationQueryDto,
    filters: PwaAppFiltersQueryDto | undefined,
    user: UserPayload,
  ) {
    const { items, total } = await this.repo.findAll(pagination, filters, user);
    return {
      items: items.map((item) => this.mapToResponse(item)),
      total,
    };
  }

  async updateApp(id: string, dto: UpdateAppDto, user: UserPayload) {
    const app = await this.repo.findOne(id);
    if (!app) throw new NotFoundException("App not found");

    const oldDomainId = app.domainId;
    const newDomainId =
      dto.domainId && dto.domainId !== oldDomainId ? dto.domainId : null;

    if (newDomainId) {
      const targetDomain = await this.repo.findDomainById(newDomainId);
      if (!targetDomain) {
        throw new RpcException({
          code: status.NOT_FOUND,
          message: `Domain with ID "${newDomainId}" not found`,
        });
      }
      if (targetDomain.pwaAppId && targetDomain.pwaAppId !== id) {
        throw new RpcException({
          code: status.ALREADY_EXISTS,
          message: `Domain is already bound to another app`,
        });
      }
    }

    await this.validateBonusAssignment(dto, app, user);

    const updated = await this.repo.update(id, { ...dto });

    if (newDomainId) {
      // Domain changed: release old, bind new.
      // handleDomainBound publishes the app on the new domain after binding.
      this.logger.log(
        `Domain swap for app ${id}: ${oldDomainId} → ${newDomainId}`,
      );
      if (oldDomainId) {
        await this.sagaOrchestrator.releaseDomain(oldDomainId);
      }
      await this.sagaOrchestrator.startPwaCreationSaga(updated.id, {
        domainId: newDomainId,
      });
    } else {
      // Same domain: no build step — pwa-router renders dynamically from the DB.
      // Just drop the shared cache so the router serves the updated config.
      let hostname = updated.domains?.[0]?.hostname;
      if (!hostname && updated.domainId) {
        const domain = await this.repo.findDomainById(updated.domainId);
        if (domain?.hostname) hostname = domain.hostname;
      }
      if (hostname) {
        this.logger.log(`Refreshing router cache for app ${id} on ${hostname}`);
        await this.routerCache.invalidateHost(hostname);
      }
    }

    return this.mapToResponse(updated);
  }

  private async validateBonusAssignment(
    dto: UpdateAppDto,
    app: { campaignId: string; bonusPresetId?: string | null },
    user: UserPayload,
  ) {
    let bonusPreset: {
      id: string;
      gameType: string;
      campaignId: string;
    } | null = null;

    if (dto.bonusPresetId !== undefined && dto.bonusPresetId !== "") {
      const preset = await this.repo.findBonusPresetById(dto.bonusPresetId);
      if (!preset) {
        throw new RpcException({
          code: status.NOT_FOUND,
          message: `BonusPreset ${dto.bonusPresetId} not found`,
        });
      }
      // SYSTEM callers are unrestricted (mirrors buildScopeFilter's SYSTEM
      // "no constraint" semantics); everyone else may only attach a preset
      // from their own campaign — the same expectCampaignId pattern as
      // SplitCoreService.resolveVariantsCampaign.
      if (user.scope !== ScopeType.SYSTEM) {
        const actorCampaignId = user.campaignId ?? user.contextId;
        if (preset.campaignId !== actorCampaignId) {
          throw new RpcException({
            code: status.PERMISSION_DENIED,
            message: "BonusPreset belongs to another campaign",
          });
        }
      }
      bonusPreset = preset;
    }

    if (dto.bonus === undefined) return;

    const effectivePresetId =
      dto.bonusPresetId !== undefined ? dto.bonusPresetId : app.bonusPresetId;
    if (!effectivePresetId) {
      throw new RpcException({
        code: status.INVALID_ARGUMENT,
        message: "bonusPresetId is required to set bonus config",
      });
    }
    const preset =
      bonusPreset ?? (await this.repo.findBonusPresetById(effectivePresetId));
    if (!preset) {
      throw new RpcException({
        code: status.NOT_FOUND,
        message: `BonusPreset ${effectivePresetId} not found`,
      });
    }
    const gameTypeDef = GAME_TYPE_REGISTRY[preset.gameType];
    if (!gameTypeDef) {
      throw new RpcException({
        code: status.FAILED_PRECONDITION,
        message: `Unknown gameType "${preset.gameType}" on preset ${preset.id}`,
      });
    }

    const configResult = buildZodSchemaFromFieldDefs(
      gameTypeDef.specificSchema,
    ).safeParse(dto.bonus.config);
    if (!configResult.success) {
      throw new RpcException({
        code: status.INVALID_ARGUMENT,
        message: `Invalid bonus.config: ${configResult.errors
          .map((e) => `${e.path}: ${e.message}`)
          .join("; ")}`,
      });
    }

    if (dto.bonus.assetOverrides) {
      const keysResult = validateAssetSlotKeys(
        Object.keys(dto.bonus.assetOverrides),
        gameTypeDef.assetSlots,
      );
      if (!keysResult.success) {
        throw new RpcException({
          code: status.INVALID_ARGUMENT,
          message: `Invalid assetOverrides keys: ${keysResult.errors
            .map((e) => e.message)
            .join("; ")}`,
        });
      }

      for (const [slot, override] of Object.entries(dto.bonus.assetOverrides)) {
        if (override && (override as any).source === "preset") {
          const refPresetId = (override as any).presetId;
          const refPreset = await this.repo.findBonusPresetById(refPresetId);
          if (
            !refPreset ||
            refPreset.campaignId !== preset.campaignId ||
            refPreset.gameType !== preset.gameType
          ) {
            throw new RpcException({
              code: status.INVALID_ARGUMENT,
              message: `assetOverrides["${slot}"] references an invalid preset (must be same campaign + gameType)`,
            });
          }
        }
      }
    }
  }

  async deleteApp(id: string) {
    const app = await this.repo.findOne(id);
    if (!app) throw new NotFoundException("App not found");

    const hostname = app.domains?.[0]?.hostname;
    const domainId = app.domains?.[0]?.id;

    await this.repo.delete(id);

    if (hostname) {
      this.logger.log(
        `Publishing delete event for app ${id} on domain ${hostname} via Saga`,
      );
      await this.sagaOrchestrator.startPwaDeletionSaga(id, {
        domain: hostname,
        domainId: domainId,
      });
    }

    return { success: true, id };
  }

  // Booleans → the same hyphenated event tokens the client sends (round-trip).
  private mapProfileToEvents(profile: any): string[] {
    if (!profile) return [];
    const tokens: Record<string, string> = {
      viewContent: "view-content",
      firstOpen: "first-open",
      reg: "reg",
      sub: "sub",
      dep: "dep",
      redep: "redep",
    };
    return Object.entries(tokens)
      .filter(([key]) => profile[key] === true)
      .map(([, token]) => token);
  }

  // Per-locale content variants — mirrors the create payload's translations[].
  private mapContentsToTranslations(app: any) {
    return (app.contents ?? [])
      .map((c: any) => ({
        language: c.locale || "",
        isDefault: !!c.isDefault,
        name: c.title || "",
        description: c.description || "",
        author: c.author || "",
        adsText: c.adsText || "",
        iconUrl: c.iconUrl || "",
        galleryUrls: c.galleryUrls || [],
        comments: (c.comments ?? []).map((m: any) => ({
          author: m.author,
          text: m.text,
          rating: Number(m.rating) || 0,
          order: m.order ?? 0,
        })),
        bonus: c.bonus != null ? JSON.stringify(c.bonus) : undefined,
      }))
      .sort((a: any, b: any) => Number(b.isDefault) - Number(a.isDefault));
  }

  public mapToConfig(app: any) {
    return {
      translations: this.mapContentsToTranslations(app),
      domainId: app.domains?.[0]?.id || app.domainId || "",
      pushScenarioId: app.pushConfigId || undefined,
      destinationUrl: app.destinationUrl || "",
      productUrl: app.productUrl || "",
      geos: app.geos || [],
      rating: Number(app.rating) || 0,
      reviewsCount: Number(app.reviewsCount) || 0,
      installCount: Number(app.installCount) || 0,
      ageLimit: Number(app.ageLimit) || undefined,
      appSize: Number(app.appSize) || undefined,
      verified: app.verified ?? false,
      commentGenerationN: app.commentGenerationN ?? undefined,
      commentGenerationRating: app.commentGenerationRating ?? undefined,
      commentGenerationPrompt: app.commentGenerationPrompt ?? "",
      terms: app.terms?.map((t: any) => ({ text: t.text })) || [],
      tags: app.tags?.map((t: any) => ({ text: t.text })) || [],
      events: this.mapProfileToEvents(app.eventsProfile),
      bonusPresetId: app.bonusPresetId || undefined,
      bonus: app.bonus
        ? JSON.stringify({
            config: app.bonus.config,
            assetOverrides: app.bonus.assetOverrides,
          })
        : undefined,
    };
  }

  public mapCloakToConfig(cloak: any) {
    if (!cloak) return null;
    return {
      id: cloak.id,
      name: cloak.name,
      segments:
        cloak.segments?.map((s: any) => {
          const geo =
            typeof s.geo === "string" ? s.geo : s.conditions?.geo || "";

          const segment: any = {
            name: s.name,
            geo: geo,
          };

          if (s.branches && s.branches.length > 0) {
            segment.branches = s.branches.map((b: any) => ({
              platform: b.platform,
              direction: b.direction,
              redirectType: b.redirectType,
              pwaId: b.pwaId,
              finalUrl: b.finalUrl,
              prelanderId: b.prelanderId,
              internalLander: b.internalLander,
              split: b.split,
              sticky: b.sticky,
              paramsTemplate: b.paramsTemplate,
              carryUtms: b.carryUtms,
            }));
          }

          return segment;
        }) || [],
    };
  }

  // Numeric Facebook pixel ids (not the internal uuids) of the pixels bound to
  // this PWA, in binding order. These go into the copyable link as `pixel_ids`.
  private numericPixelIds(app: any): string[] {
    return (app.pixels ?? [])
      .map((p: any) => p.pixelToken?.pixelId)
      .filter((id: any) => id != null)
      .map((id: any) => id.toString());
  }

  // The copyable PWA link. Carries `pixel_ids` (comma-separated numeric pixel
  // ids) when the PWA has pixels bound, so a buyer can paste it as-is.
  private buildPwaUrl(hostname: string, app: any): string {
    if (!hostname) return "";
    const pixelIds = this.numericPixelIds(app);
    const pixelParam = pixelIds.length
      ? `pixel_ids=${pixelIds.join(",")}&`
      : "";
    return `https://${hostname}?${pixelParam}utm_source=facebook&sub1=<your-sub>&offer_id=<your-offer-id>`;
  }

  private mapToResponse(app: any) {
    const domainObj = app.domains?.[0];
    const hostname = domainObj?.hostname || "";
    const domainId = domainObj?.id || app.domainId || "";

    return {
      id: app.id,
      name: app.name,
      domain: hostname,
      domainId,
      buildUrl: this.buildPwaUrl(hostname, app),
      config: this.mapToConfig(app),
      orgId: app.organization?.id || "",
      orgName: app.organization?.name || "",
      teamId: app.team?.id,
      teamName: app.team?.name,
      destinationUrl: app.destinationUrl || "",
      productUrl: app.productUrl || "",
      ownerId:
        app.creatorCampaign?.userProfileId ||
        app.creatorTeam?.userProfileId ||
        "",
      ownerName:
        app.creatorCampaign?.profile?.username ||
        app.creatorTeam?.profile?.username ||
        "",
      cloakId: app.cloakId,
      pushScenarioId: app.pushConfigId || null,
      geos: app.geos || [],
      // Advanced → Tracking Events: the pixels this PWA fires CAPI events to.
      pixelIds: (app.pixels ?? []).map((p: any) => p.pixelTokenId),
      pixels: (app.pixels ?? []).map((p: any) => ({
        id: p.pixelTokenId,
        pixelId: p.pixelToken?.pixelId != null ? p.pixelToken.pixelId.toString() : null,
        token: p.pixelToken?.token ?? null,
        description: p.pixelToken?.description ?? null,
        status: p.pixelToken?.status ?? null,
      })),
    };
  }
}
