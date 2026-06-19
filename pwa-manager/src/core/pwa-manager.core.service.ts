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
import { UserPayload } from "../../../pwa-shared/src/types/auth/dto/user-payload.dto";

@Injectable()
export class PwaManagerCoreService {
  private readonly logger = new Logger(PwaManagerCoreService.name);

  constructor(
    private readonly repo: PwaManagerRepository,
    @Inject(forwardRef(() => PwaSagaOrchestrator))
    private readonly sagaOrchestrator: PwaSagaOrchestrator,
  ) {}

  async createApp(data: CreateAppDto, user: UserPayload) {
    if (!data.domainId?.trim()) {
      throw new RpcException({
        code: status.INVALID_ARGUMENT,
        message: 'domainId is required',
      });
    }

    this.logger.log(`Creating PWA app record: ${data.name}`);

    const vapidKeys = webpush.generateVAPIDKeys();

    const pwaApp = await this.repo.createApp(
      {
        ...data,
        ownerId: user.id,
        status: "building" as any,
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
      buildUrl: domain?.hostname
        ? `https://${domain.hostname}?pixel_id=<your-pixel-id>&fbclid=<your-fb-clid>&utm_source=facebook&sub1=<your-sub>&offer_id=<your-offer-id>`
        : "",
    };
  }

  async findOne(id: string) {
    const app = await this.repo.findOne(id);
    if (!app) throw new NotFoundException(`App with ID ${id} not found`);
    return this.mapToResponse(app);
  }

  async getStatuses(ids: string[]) {
    const apps = await this.repo.findManyByIds(ids);
    return {
      items: apps.map(app => ({ id: app.id, status: app.status }))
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

  async updateApp(id: string, dto: UpdateAppDto) {
    const app = await this.repo.findOne(id);
    if (!app) throw new NotFoundException("App not found");

    // Atomic re-check: re-read status right before the write to close the TOCTOU window.
    // repo.update() sets status="building" so two concurrent calls can't both sneak through.
    if (await this.repo.isBuilding(id)) {
      this.logger.warn(`updateApp blocked: app ${id} is building`);
      throw new RpcException({ code: status.FAILED_PRECONDITION, message: 'App is currently building and cannot be edited' });
    }

    const oldDomainId = app.domainId;
    const newDomainId =
      dto.domainId && dto.domainId !== oldDomainId ? dto.domainId : null;

    if (newDomainId) {
      const targetDomain = await this.repo.findDomainById(newDomainId);
      if (!targetDomain) {
        throw new RpcException({ code: status.NOT_FOUND, message: `Domain with ID "${newDomainId}" not found` });
      }
      if (targetDomain.pwaAppId && targetDomain.pwaAppId !== id) {
        throw new RpcException({ code: status.ALREADY_EXISTS, message: `Domain is already bound to another app` });
      }
    }

    const updated = await this.repo.update(id, {
      ...dto,
      status: "building" as any,
    });

    if (newDomainId) {
      // Domain changed: release old, bind new.
      // handleDomainBound will trigger the build automatically after binding.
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
      // Same domain: resolve hostname, trigger rebuild directly.
      let hostname = updated.domains?.[0]?.hostname;
      if (!hostname && updated.domainId) {
        const domain = await this.repo.findDomainById(updated.domainId);
        if (domain?.hostname) hostname = domain.hostname;
      }
      if (hostname) {
        this.logger.log(
          `Triggering rebuild for app ${id} on domain ${hostname}`,
        );
        await this.sagaOrchestrator.startPwaRebuildSaga(
          updated.id,
          hostname,
          updated.domains?.[0]?.id || updated.domainId || '',
          this.mapToConfig(updated),
        );
      } else {
        this.logger.warn(
          `No domain hostname found for app ${id} — rebuild skipped`,
        );
      }
    }

    return this.mapToResponse(updated);
  }

  async deleteApp(id: string) {
    const app = await this.repo.findOne(id);
    if (!app) throw new NotFoundException("App not found");
    if (await this.repo.isBuilding(id)) {
      this.logger.warn(`deleteApp blocked: app ${id} is building`);
      throw new RpcException({ code: status.FAILED_PRECONDITION, message: 'App is currently building and cannot be deleted' });
    }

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

  private mapProfileToEvents(profile: any): string[] {
    if (!profile) return [];
    const events: string[] = [];
    for (const [key, value] of Object.entries(profile)) {
      if (value === true) {
        events.push(key);
      }
    }
    return events;
  }

  public mapToConfig(app: any) {
    const content =
      app.contents?.find((c: any) => c.locale === app.mainLocale) ||
      app.contents?.[0];
    return {
      pwaAppId: app.id || "",
      name: app.name,
      description: content?.description || "",
      lang: app.mainLocale || "en",
      tags: app.tags?.map((t: any) => ({ text: t.text })) || [],
      terms: app.terms?.map((t: any) => ({ text: t.text })) || [],
      comments:
        app.comments?.map((c: any) => ({
          author: c.author,
          text: c.text,
          rating: Number(c.rating) || 0,
          date: c.date || "",
        })) || [],
      events: this.mapProfileToEvents(app.eventsProfile),
      destinationUrl: app.destinationUrl || "",
      productUrl: app.productUrl || "",
      author: app.author || "",
      rating: app.rating || "",
      vapidPublicKey: app.vapidPublicKey || "",
      adsText: app.adsText || "",
      category: app.category || "",
      categorySubtitle: app.categorySubtitle || "",
      reviewsCount: Number(app.reviewsCount) || 0,
      reviewsCountLabel: app.reviewsCountLabel || "",
      appSize: Number(app.appSize) || 0,
      appSizeLabel: app.appSizeLabel || "",
      installCount: Number(app.installCount) || 0,
      installCountLabel: app.installCountLabel || "",
      ageLimit: Number(app.ageLimit) || 0,
      ageLimitLabel: app.ageLimitLabel || "",
      iconUrl: app.iconUrl || "",
      galleryUrls: app.galleryUrls || [],
      // Persisted gallery order: galleryUrls is stored already sorted in the
      // order the user requested, so the array index is the order. Expose it
      // explicitly so the frontend can render and re-edit the gallery in order.
      gallery: (app.galleryUrls || []).map((url: string, index: number) => ({
        url,
        order: index,
      })),
      geos: app.geos || [],
      cloak: app.selectedCloak
        ? this.mapCloakToConfig(app.selectedCloak)
        : null,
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

  private mapToResponse(app: any) {
    const domainObj = app.domains?.[0];
    const hostname = domainObj?.hostname || "";
    const domainId = domainObj?.id || app.domainId || "";

    return {
      id: app.id,
      name: app.name,
      domain: hostname,
      domainId,
      status: app.status,
      buildUrl: hostname
        ? `https://${hostname}?pixel_id=<your-pixel-id>&fbclid=<your-fb-clid>&utm_source=facebook&sub1=<your-sub>&offer_id=<your-offer-id>`
        : "",
      config: this.mapToConfig(app),
      campaignId: app.campaign?.id || "",
      campaignName: app.campaign?.name || "",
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
      pushConfigId: app.pushConfigId || null,
      geos: app.geos || [],
    };
  }
}
