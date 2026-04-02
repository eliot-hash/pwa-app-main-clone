import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { PwaManagerRepository } from './pwa-manager.repository';
import { CreateAppDto, UpdateAppDto, PaginationQueryDto, PwaAppFiltersQueryDto } from '../../../pwa-shared/src';
import { GeneratorPublisher } from '../generator/generator.publisher';
import { UserPayload } from "../../../pwa-shared/src/types/auth/dto/user-payload.dto";

@Injectable()
export class PwaManagerCoreService {
    private readonly logger = new Logger(PwaManagerCoreService.name);

    constructor(
        private readonly repo: PwaManagerRepository,
        private readonly builderPub: GeneratorPublisher
    ) { }

    async createApp(data: CreateAppDto, user: UserPayload) {
        this.logger.log(`Creating PWA app record: ${data.name}`);

        const pwaApp = await this.repo.createApp({
            ...data,
            ownerId: user.id,
            status: 'building' as any,
        }, user.scope);

        const hostname = pwaApp.domains?.[0]?.hostname;
        const builderPayload = {
            appId: pwaApp.id,
            domainId: data.domainId,
            domain: hostname || 'unknown',
            config: {
                name: data.name,
                description: data.description,
                lang: data.lang,
                tags: data.tags,
                terms: data.terms,
                comments: data.comments,
                events: data.events,
                destinationUrl: data.destinationUrl,
                productUrl: data.productUrl,
                author: data.author,
                rating: data.rating,

                adsText: data.adsText,
                category: data.category,
                categorySubtitle: data.categorySubtitle,
                reviewsCount: data.reviewsCount,
                reviewsCountLabel: data.reviewsCountLabel,
                appSize: data.appSize,
                appSizeLabel: data.appSizeLabel,
                installCount: data.installCount,
                installCountLabel: data.installCountLabel,
                ageLimit: data.ageLimit,
                ageLimitLabel: data.ageLimitLabel,
                iconUrl: (pwaApp as any).iconUrl || '',
                galleryUrls: (pwaApp as any).galleryUrls || [],
                geos: data.geos || [],
                cloak: pwaApp.selectedCloak ? this.mapCloakToConfig(pwaApp.selectedCloak) : null,
            }
        };

        const builderPayloadStr = JSON.stringify(builderPayload, null, 2);
        this.logger.log(`Dispatching to Builder plugin. Payload:\n${builderPayloadStr}`);

        await this.builderPub.createApp(builderPayload);
        return this.mapToResponse(pwaApp);
    }

    async findOne(id: string) {
        const app = await this.repo.findOne(id);
        if (!app) throw new NotFoundException(`App with ID ${id} not found`);
        return this.mapToResponse(app);
    }

    async getAllApps(pagination: PaginationQueryDto, filters: PwaAppFiltersQueryDto | undefined, user: UserPayload) {
        const { items, total } = await this.repo.findAll(pagination, filters, user);
        return {
            items: items.map(item => this.mapToResponse(item)),
            total
        };
    }

    async updateApp(id: string, dto: UpdateAppDto) {
        const app = await this.repo.findOne(id);
        if (!app) throw new NotFoundException('App not found');

        const updated = await this.repo.update(id, {
            ...dto,
            status: 'building' as any,
        });
        const hostname = updated.domains?.[0]?.hostname;
        if (hostname) {
            const builderPayload = {
                appId: updated.id,
                domainId: updated.domainId,
                domain: hostname,
                config: this.mapToConfig(updated)
            };

            this.logger.log(`Triggering rebuild for app ${id} on domain ${hostname}`);
            await this.builderPub.rebuildApp(builderPayload);
        }
        return this.mapToResponse(updated);
    }

    async deleteApp(id: string) {
        const app = await this.repo.findOne(id);
        if (!app) throw new NotFoundException('App not found');

        const hostname = app.domains?.[0]?.hostname;
        const domainId = app.domains?.[0]?.id;

        await this.repo.delete(id);

        if (hostname) {
            this.logger.log(`Publishing delete event for app ${id} on domain ${hostname}`);
            await this.builderPub.deleteApp({
                appId: id,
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

    private mapToConfig(app: any) {
        const content = app.contents?.find((c: any) => c.locale === app.mainLocale) || app.contents?.[0];
        return {
            name: app.name,
            description: content?.description || '',
            lang: app.mainLocale || 'en',
            tags: app.tags?.map((t: any) => ({ text: t.text })) || [],
            terms: app.terms?.map((t: any) => ({ text: t.text })) || [],
            comments: app.comments?.map((c: any) => ({ author: c.author, text: c.text, rating: c.rating, date: c.date })) || [],
            events: this.mapProfileToEvents(app.eventsProfile),
            destinationUrl: app.destinationUrl || '',
            productUrl: app.productUrl || '',
            author: app.author || '',
            rating: app.rating || '',
            adsText: app.adsText || '',
            category: app.category || '',
            categorySubtitle: app.categorySubtitle || '',
            reviewsCount: Number(app.reviewsCount) || 0,
            reviewsCountLabel: app.reviewsCountLabel || '',
            appSize: Number(app.appSize) || 0,
            appSizeLabel: app.appSizeLabel || '',
            installCount: Number(app.installCount) || 0,
            installCountLabel: app.installCountLabel || '',
            ageLimit: Number(app.ageLimit) || 0,
            ageLimitLabel: app.ageLimitLabel || '',
            iconUrl: app.iconUrl || '',
            galleryUrls: app.galleryUrls || [],
            geos: app.geos || [],
            cloak: app.selectedCloak ? this.mapCloakToConfig(app.selectedCloak) : null,
        };
    }

    private mapCloakToConfig(cloak: any) {
        if (!cloak) return null;
        return {
            id: cloak.id,
            name: cloak.name,
            segments: cloak.segments?.map((s: any) => {
                const geo = typeof s.geo === 'string' ? s.geo : (s.conditions?.geo || '');

                const segment: any = {
                    name: s.name,
                    geo: geo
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
                        carryUtms: b.carryUtms
                    }));
                }

                return segment;
            }) || []
        };
    }

    private mapToResponse(app: any) {
        const domainObj = app.domains?.[0];
        const hostname = domainObj?.hostname || '';
        const domainId = domainObj?.id || '';

        return {
            id: app.id,
            name: app.name,
            domain: hostname,
            domainId,
            status: app.status,
            buildUrl: hostname ? `https://${hostname}?pixel_id=<your-pixel-id>&fbclid=<your-fb-clid>&utm_source=facebook&sub1=<your-sub>&offer_id=<your-offer-id>` : '',
            config: this.mapToConfig(app),
            campaignId: app.campaign?.id || '',
            campaignName: app.campaign?.name || '',
            teamId: app.team?.id,
            teamName: app.team?.name,
            destinationUrl: app.destinationUrl || '',
            productUrl: app.productUrl || '',
            ownerId: app.creatorCampaign?.userProfileId || app.creatorTeam?.userProfileId || '',
            ownerName: app.creatorCampaign?.profile?.username || app.creatorTeam?.profile?.username || '',
            cloakId: app.cloakId,
            geos: app.geos || [],
        };
    }
}