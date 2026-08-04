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

    await this.assertDomainNotHeldBySplit(data.domainId);

    if (data.bonusPresetId !== undefined && data.bonusPresetId !== "") {
      await this.assertBonusPresetAssignable(data.bonusPresetId, user);
    }

    if (data.cloakConfigId !== undefined && data.cloakConfigId !== "") {
      await this.assertCloakConfigAssignable(data.cloakConfigId, user);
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
    await this.assertDomainNotHeldBySplit(data.domainId);

    // Pixel bindings only survive the clone when the token belongs to the org
    // the clone is created in (the caller's org). createApp re-resolves
    // pixelIds against that org and hard-fails on anything else, which would
    // kill the whole clone over tokens from another org or with no org at all.
    const targetOrgId = await this.repo.resolveOrgIdForUser(
      user.id,
      user.scope,
    );
    const sourcePixels = source.pixels ?? [];
    const clonablePixels = sourcePixels.filter(
      (p: any) => p.pixelToken?.orgId && p.pixelToken.orgId === targetOrgId,
    );
    if (clonablePixels.length < sourcePixels.length) {
      const dropped = sourcePixels
        .filter((p: any) => !clonablePixels.includes(p))
        .map((p: any) => p.pixelTokenId);
      this.logger.warn(
        `Clone of PWA ${data.id}: dropping ${dropped.length} pixel binding(s) outside org ${targetOrgId}: ${dropped.join(", ")}`,
      );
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
      name: await this.uniqueCloneName(
        data.name?.trim() || source.name,
        targetOrgId,
      ),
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
      cloakConfigId: source.cloakConfigId || undefined,
      pushScenarioId: source.pushConfigId || undefined,
      commentGenerationN: source.commentGenerationN ?? undefined,
      commentGenerationRating: source.commentGenerationRating ?? undefined,
      commentGenerationPrompt: source.commentGenerationPrompt ?? undefined,
      // Internal pixel-token uuids resolve as-is in resolvePixelTokenIds.
      pixelIds: clonablePixels.map((p: any) => p.pixelTokenId),
    } as unknown as CreateAppDto;

    this.logger.log(
      `Cloning PWA ${data.id} → domain ${data.domainId} (${targetDomain.hostname})`,
    );
    return this.createApp(cloneDto, user);
  }

  /**
   * "Name" → "Name (1)" → "Name (2)": if the requested name is already taken
   * in the org the clone lands in, append the first free numeric suffix so two
   * apps never share a name after cloning. A trailing " (N)" on the requested
   * name is treated as the counter, not part of the base.
   */
  private async uniqueCloneName(
    requested: string,
    orgId: string | null,
  ): Promise<string> {
    const m = requested.match(/^(.*?)\s*\((\d+)\)$/);
    const base = m ? m[1] : requested;
    const existing = new Set(
      await this.repo.findAppNamesByPrefix(orgId, base),
    );
    if (!existing.has(requested)) return requested;
    for (let n = 1; ; n++) {
      const candidate = `${base} (${n})`;
      if (!existing.has(candidate)) return candidate;
    }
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
      await this.assertDomainNotHeldBySplit(newDomainId);
    }

    if (dto.bonusPresetId !== undefined && dto.bonusPresetId !== "") {
      await this.assertBonusPresetAssignable(dto.bonusPresetId, user);
    }

    if (dto.cloakConfigId !== undefined && dto.cloakConfigId !== "") {
      await this.assertCloakConfigAssignable(dto.cloakConfigId, user);
    }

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

  // A domain held by a live split is occupied, but nothing on the domain row
  // says so: a split fans out to several PWAs, so it writes neither `pwaAppId`
  // nor a status change and the domain still reads `active` ("free"). Binding a
  // PWA to it would silently kill the split — the router resolves a direct
  // hostname binding first and only falls back to the split, so 100% of the
  // traffic would land on this one PWA with no error raised anywhere.
  private async assertDomainNotHeldBySplit(domainId: string) {
    const split = await this.repo.findActiveSplitForDomain(domainId);
    if (split) {
      throw new RpcException({
        code: status.FAILED_PRECONDITION,
        message: "Domain is already used by a split — delete the split first",
      });
    }
  }

  private async assertBonusPresetAssignable(
    bonusPresetId: string,
    user: UserPayload,
  ) {
    const preset = await this.repo.findBonusPresetById(bonusPresetId);
    if (!preset) {
      throw new RpcException({
        code: status.NOT_FOUND,
        message: `BonusPreset ${bonusPresetId} not found`,
      });
    }
    if (user.scope !== ScopeType.SYSTEM) {
      const actorOrgId = user.orgId ?? user.contextId;
      if (preset.orgId !== actorOrgId) {
        throw new RpcException({
          code: status.PERMISSION_DENIED,
          message: "BonusPreset belongs to another organization",
        });
      }
    }
  }

  // The cloak config is the PWA's geo gate at runtime, so it must belong to the
  // actor's own organization — same rule as the bonus preset.
  private async assertCloakConfigAssignable(
    cloakConfigId: string,
    user: UserPayload,
  ) {
    const config = await this.repo.findCloakConfigById(cloakConfigId);
    if (!config) {
      throw new RpcException({
        code: status.NOT_FOUND,
        message: `CloakConfig ${cloakConfigId} not found`,
      });
    }
    if (user.scope !== ScopeType.SYSTEM) {
      const actorOrgId = user.orgId ?? user.contextId;
      if (config.orgId !== actorOrgId) {
        throw new RpcException({
          code: status.PERMISSION_DENIED,
          message: "CloakConfig belongs to another organization",
        });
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
    };
  }

  // The copyable PWA link. Pixels are NOT carried in the URL — the store/event
  // pipeline resolves them server-side from the domain's PWA bindings
  // (pwa_pixels), so the link stays clean and the bindings are the single
  // source of truth.
  private buildPwaUrl(hostname: string, app: any): string {
    if (!hostname) return "";
    return `https://${hostname}?utm_source=facebook&sub1=<your-sub>&offer_id=<your-offer-id>`;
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
      cloakConfigId: app.cloakConfigId || null,
      cloakConfig: app.cloakConfig
        ? {
            id: app.cloakConfig.id,
            name: app.cloakConfig.name,
            allowedGeos: app.cloakConfig.allowedGeos ?? [],
          }
        : null,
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
