import { Injectable } from "@nestjs/common";
import { RpcException } from "@nestjs/microservices";
import { status } from "@grpc/grpc-js";
import {
  PrismaService,
  Prisma,
  PwaStatus,
} from "../../../pwa-prisma/src";
import {
  CreateAppDto,
  UpdateAppDto,
  PaginationQueryDto,
  PwaAppStatus,
  PwaAppFiltersQueryDto,
  ResourceType,
} from "../../../pwa-shared/src";
import { UserPayload } from "../../../pwa-shared/src/types/auth/dto/user-payload.dto";
import { ScopeType } from "../../../pwa-shared/src/types/org/roles/enums/scope.enum";
import { buildScopeFilter } from "../../../pwa-shared/src/common/access/build-scope-filter";

const appInclude = {
  details: true,
  contents: { include: { comments: { orderBy: { order: "asc" } } } },
  tags: true,
  terms: true,
  comments: true,
  eventsProfile: true,
  organization: { select: { id: true, name: true } },
  team: { select: { id: true, name: true } },
  creatorCampaign: {
    select: {
      id: true,
      userProfileId: true,
      profile: { select: { username: true } },
    },
  },
  creatorTeam: {
    select: {
      id: true,
      userProfileId: true,
      profile: { select: { username: true } },
    },
  },
  domains: true,
  pixels: { include: { pixelToken: true } },
  cloakConfig: {
    select: { id: true, name: true, allowedGeos: true },
  },
} satisfies Prisma.PwaAppInclude;

export type PwaAppWithRelations = Prisma.PwaAppGetPayload<{
  include: typeof appInclude;
}>;

@Injectable()
export class PwaManagerRepository {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Builds the ordered list of gallery URLs that gets persisted.
   * When `gallery` (url + order) is provided it wins over the legacy
   * `galleryUrls` and is sorted by `order` ascending; items without an
   * explicit order keep their upload order. Since `galleryUrls` is a Postgres
   * array it preserves this order on read, so the frontend gets the gallery
   * back in exactly the order the user requested.
   */
  private resolveGalleryUrls(
    data: Partial<CreateAppDto>,
  ): string[] | undefined {
    if (data.gallery && data.gallery.length > 0) {
      return data.gallery
        .map((img, index) => ({ img, index }))
        .sort((a, b) => {
          const orderA = a.img.order ?? a.index;
          const orderB = b.img.order ?? b.index;
          return orderA !== orderB ? orderA - orderB : a.index - b.index;
        })
        .map(({ img }) => img.url);
    }
    return data.galleryUrls;
  }

  /**
   * Resolves the `pixelIds` a client sends (Advanced → Tracking Events) to real
   * PixelToken uuids for the pwa_pixels M2M. Accepts BOTH the token uuid `id`
   * and the numeric Facebook `pixelId` (the panel shows the latter as "ID"), so
   * either form works. Resolution is scoped to the PWA's organization. Throws a
   * clean INVALID_ARGUMENT listing anything that doesn't resolve — otherwise the
   * raw Prisma FK error (pwa_pixels_pixel_token_id_fkey) rolls back the whole
   * create/update.
   */
  private async resolvePixelTokenIds(
    tx: Prisma.TransactionClient,
    entries: string[],
    orgId: string,
  ): Promise<string[]> {
    const wanted = [
      ...new Set(entries.map((e) => String(e).trim()).filter(Boolean)),
    ];
    if (!wanted.length) return [];

    const uuids = wanted.filter((e) =>
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(e),
    );
    const numerics = wanted.filter((e) => /^[0-9]{1,18}$/.test(e));

    const tokens = await tx.pixelToken.findMany({
      where: {
        orgId,
        OR: [
          ...(uuids.length ? [{ id: { in: uuids } }] : []),
          ...(numerics.length
            ? [{ pixelId: { in: numerics.map((n) => BigInt(n)) } }]
            : []),
        ],
      },
      select: { id: true, pixelId: true },
    });

    const byId = new Map(tokens.map((t) => [t.id, t.id]));
    const byPixel = new Map(
      tokens
        .filter((t) => t.pixelId != null)
        .map((t) => [t.pixelId!.toString(), t.id]),
    );

    const resolved: string[] = [];
    const unknown: string[] = [];
    for (const e of wanted) {
      const id = byId.get(e) ?? byPixel.get(e);
      if (id) resolved.push(id);
      else unknown.push(e);
    }
    if (unknown.length) {
      throw new RpcException({
        code: status.INVALID_ARGUMENT,
        message: `Unknown pixel token(s) for this organization: ${unknown.join(", ")}`,
      });
    }
    return [...new Set(resolved)];
  }

  /**
   * The org a create/clone by this user will land in — same resolution
   * createApp does (team's org for TEAM scope, the user's org otherwise).
   */
  async resolveOrgIdForUser(
    userProfileId: string,
    scope: ScopeType,
  ): Promise<string | null> {
    if (scope === ScopeType.TEAM) {
      const teamUser = await this.prisma.teamUser.findUnique({
        where: { userProfileId },
        include: { team: { select: { orgId: true } } },
      });
      return teamUser?.team.orgId ?? null;
    }
    const orgUser = await this.prisma.organizationUser.findUnique({
      where: { userProfileId },
      select: { orgId: true },
    });
    return orgUser?.orgId ?? null;
  }

  /** App names in the org starting with `prefix` — for clone-name dedup. */
  async findAppNamesByPrefix(
    orgId: string | null,
    prefix: string,
  ): Promise<string[]> {
    const apps = await this.prisma.pwaApp.findMany({
      where: {
        ...(orgId ? { orgId } : {}),
        name: { startsWith: prefix },
      },
      select: { name: true },
    });
    return apps.map((a) => a.name);
  }

  async createApp(data: CreateAppDto, scope: ScopeType) {
    const eventsConfig = this.mapEventsToProfile(data.events);

    let orgId: string;
    let orgUserId: string | null = null;
    let teamUserId: string | null = null;
    let teamId: string | null = null;

    if (scope === ScopeType.TEAM) {
      const teamUser = await this.prisma.teamUser.findUnique({
        where: { userProfileId: data.ownerId },
        include: { team: { select: { orgId: true } } },
      });
      if (!teamUser) {
        throw new Error("User is not linked to any team");
      }
      orgId = teamUser.team.orgId;
      teamId = teamUser.teamId;
      teamUserId = teamUser.id;
    } else {
      const orgUser = await this.prisma.organizationUser.findUnique({
        where: { userProfileId: data.ownerId },
        select: { orgId: true, id: true },
      });
      if (!orgUser) {
        throw new Error("User is not linked to any organization");
      }
      orgId = orgUser.orgId;
      orgUserId = orgUser.id;
    }

    // Per-locale content. Fall back to legacy single-locale fields if a caller
    // still sends name/description/comments at the top level.
    const translations: any[] = [...(data.translations ?? [])];
    if (!translations.length && data.name) {
      translations.push({
        language: data.lang || "en",
        isDefault: true,
        name: data.name,
        description: data.description,
        author: data.author,
        adsText: data.adsText,
        iconUrl: data.iconUrl,
        galleryUrls: this.resolveGalleryUrls(data),
        comments: data.comments,
      });
    }
    const defaultT =
      translations.find((t) => t.isDefault) ?? translations[0] ?? null;
    const mainLocale = data.lang || defaultT?.language || "en";
    const appName = defaultT?.name || data.name || "Untitled";

    return this.prisma.$transaction(async (tx) => {
      const pwaApp = await tx.pwaApp.create({
        data: {
          name: appName,
          status: PwaAppStatus.DRAFT as any,
          mainLocale,
          domainId: data.domainId,
          destinationUrl: data.destinationUrl,
          productUrl: data.productUrl,

          // App-level mirror of the default locale (fallback for consumers).
          author: defaultT?.author ?? data.author,
          rating: data.rating != null ? String(data.rating) : null,
          adsText: defaultT?.adsText ?? data.adsText,
          iconUrl: defaultT?.iconUrl ?? data.iconUrl,
          galleryUrls:
            defaultT?.galleryUrls ?? this.resolveGalleryUrls(data) ?? [],

          category: data.category,
          categorySubtitle: data.categorySubtitle,

          installCount: data.installCount,
          installCountLabel: data.installCountLabel,

          reviewsCount: data.reviewsCount,
          reviewsCountLabel: data.reviewsCountLabel,

          appSize: data.appSize,
          appSizeLabel: data.appSizeLabel,

          ageLimit: data.ageLimit,
          ageLimitLabel: data.ageLimitLabel,
          verified: data.verified ?? false,

          ownerId: data.ownerId,
          orgId: orgId,
          bonusPresetId: data.bonusPresetId || null,
          cloakConfigId: data.cloakConfigId || null,
          pushConfigId:
            data.pushScenarioId || (data as any).pushConfigId || null,
          commentGenerationN: data.commentGenerationN ?? null,
          commentGenerationRating: data.commentGenerationRating ?? null,
          commentGenerationPrompt: data.commentGenerationPrompt ?? null,
          ...(teamId ? { teamId } : {}),

          ...(orgUserId
            ? { createdByCampaignUserId: orgUserId }
            : {}),
          ...(teamUserId ? { createdByTeamUserId: teamUserId } : {}),

          geos: data.geos || [],

          vapidPublicKey: (data as any).vapidPublicKey || null,
          vapidPrivateKey: (data as any).vapidPrivateKey || null,
          vapidSubject: (data as any).vapidSubject || null,

          details: {
            create: {
              publicName: appName,
              iconUrl: defaultT?.iconUrl ?? data.iconUrl,
            },
          },
          contents: {
            create: translations.map((t) => ({
              locale: t.language,
              title: t.name,
              description: t.description,
              author: t.author,
              adsText: t.adsText,
              iconUrl: t.iconUrl,
              galleryUrls: t.galleryUrls ?? [],
              isDefault: !!t.isDefault,
            })),
          },
          tags: { create: (data.tags ?? []).map((t) => ({ text: t.text })) },
          terms: { create: (data.terms ?? []).map((t) => ({ text: t.text })) },
          eventsProfile: { create: eventsConfig },
        },
        include: { contents: true },
      });

      // Per-locale comments: linked to both the app and their content row.
      // (Can't be nested under content since PwaComment.pwaAppId is required.)
      const contentByLocale = new Map(
        pwaApp.contents.map((c) => [c.locale, c]),
      );
      for (const t of translations) {
        const content = contentByLocale.get(t.language);
        const comments: any[] = t.comments ?? [];
        if (!content || !comments.length) continue;
        await tx.pwaComment.createMany({
          data: comments.map((c, i) => ({
            pwaAppId: pwaApp.id,
            contentId: content.id,
            author: c.author,
            text: c.text,
            rating: c.rating ?? null,
            date: c.date ?? null,
            order: c.order ?? i,
          })),
        });
      }

      // Advanced → Tracking Events: the pixels this PWA fires CAPI events to
      // (M2M). Every tracked event fans out to all of them.
      if (data.pixelIds?.length) {
        const pixelTokenIds = await this.resolvePixelTokenIds(
          tx,
          data.pixelIds,
          orgId,
        );
        if (pixelTokenIds.length) {
          await tx.pwaPixel.createMany({
            data: pixelTokenIds.map((pixelTokenId) => ({
              pwaAppId: pwaApp.id,
              pixelTokenId,
            })),
            skipDuplicates: true,
          });
        }
      }

      // Write the Kafka intent atomically with the pwaApp record.
      // The OutboxPollerWorker will pick this up and publish to Kafka.
      // If this transaction rolls back, the event is never written → no orphaned DB record.
      await (tx as any).outboxEvent.create({
        data: {
          topic: "domain.bind.requested",
          payload: { pwaId: pwaApp.id, domainId: data.domainId },
        },
      });

      return tx.pwaApp.findUniqueOrThrow({
        where: { id: pwaApp.id },
        include: appInclude,
      });
    });
  }

  async findUnprocessedOutboxEvents(
    limit = 50,
  ): Promise<{ id: string; topic: string; payload: any }[]> {
    return (this.prisma as any).outboxEvent.findMany({
      where: { processedAt: null },
      orderBy: { createdAt: "asc" },
      take: limit,
    });
  }

  async markOutboxEventProcessed(id: string): Promise<void> {
    await (this.prisma as any).outboxEvent.update({
      where: { id },
      data: { processedAt: new Date() },
    });
  }

  async findOne(id: string) {
    return this.prisma.pwaApp.findUnique({
      where: { id },
      include: appInclude,
    });
  }

  findBonusPresetById(id: string) {
    return this.prisma.bonusPreset.findFirst({
      where: { id, isDeleted: false },
    });
  }

  findCloakConfigById(id: string) {
    return this.prisma.cloakConfig.findFirst({
      where: { id, isDeleted: false },
    });
  }

  async findManyByIds(ids: string[]) {
    return this.prisma.pwaApp.findMany({
      where: { id: { in: ids } },
      select: { id: true, status: true },
    });
  }

  async findAll(
    pagination: PaginationQueryDto,
    filters?: PwaAppFiltersQueryDto,
    user?: UserPayload,
  ) {
    const { limit = 10, offset = 0 } = pagination;

    const where: Prisma.PwaAppWhereInput = {
      isDeleted: false,
    };

    const andConditions: Prisma.PwaAppWhereInput[] = [];

    if (user) {
      const scopeFilter = buildScopeFilter(
        user,
        ResourceType.PWA,
      ) as Prisma.PwaAppWhereInput;
      if (Object.keys(scopeFilter).length) {
        andConditions.push(scopeFilter);
      }
    }

    if (filters?.status) {
      where.status = filters.status as PwaAppStatus.PUBLISHED;
    }

    if (filters?.orgId && (!user || user.scope === ScopeType.SYSTEM)) {
      where.orgId = filters.orgId;
    }

    if (filters?.orgName) {
      where.organization = {
        name: { contains: filters.orgName, mode: "insensitive" },
      };
    }

    if (filters?.teamName) {
      where.team = {
        name: { contains: filters.teamName, mode: "insensitive" },
      };
    }

    if (filters?.ownerName) {
      andConditions.push({
        OR: [
          {
            creatorCampaign: {
              profile: {
                username: { contains: filters.ownerName, mode: "insensitive" },
              },
            },
          },
          {
            creatorTeam: {
              profile: {
                username: { contains: filters.ownerName, mode: "insensitive" },
              },
            },
          },
        ],
      });
    }

    if (filters?.ownerId) {
      andConditions.push({
        OR: [
          { creatorCampaign: { userProfileId: filters.ownerId } },
          { creatorTeam: { userProfileId: filters.ownerId } },
        ],
      });
    }

    if (filters?.name) {
      where.name = { contains: filters.name, mode: "insensitive" };
    }

    if (filters?.domain) {
      where.domains = {
        some: { hostname: { contains: filters.domain, mode: "insensitive" } },
      };
    }

    if (filters?.search) {
      andConditions.push({
        OR: [
          { name: { contains: filters.search, mode: "insensitive" } },
          {
            domains: {
              some: {
                hostname: { contains: filters.search, mode: "insensitive" },
              },
            },
          },
        ],
      });
    }

    if (andConditions.length) {
      where.AND = andConditions;
    }

    const [items, total] = await this.prisma.$transaction([
      this.prisma.pwaApp.findMany({
        where,
        take: Number(limit),
        skip: Number(offset),
        orderBy: { createdAt: "desc" },
        include: appInclude,
      }),
      this.prisma.pwaApp.count({ where }),
    ]);
    return { items, total };
  }

  async update(id: string, data: UpdateAppDto) {
    return this.prisma.$transaction(async (tx) => {
      const defined = <T>(v: T | undefined): v is T => v !== undefined;

      const galleryUrls = this.resolveGalleryUrls(data);

      const updateData: Prisma.PwaAppUncheckedUpdateInput = {
        ...(defined(data.name) && { name: data.name }),
        // status is server-managed (saga: draft → published on domain bind);
        // never accept it from the client update payload.
        ...(defined(data.lang) && { mainLocale: data.lang }),
        ...(defined(data.destinationUrl) && {
          destinationUrl: data.destinationUrl,
        }),
        ...(defined(data.productUrl) && { productUrl: data.productUrl }),
        ...(defined(data.author) && { author: data.author }),
        ...(defined(data.rating) && { rating: String(data.rating) }),
        ...(defined(data.adsText) && { adsText: data.adsText }),
        ...(defined(data.category) && { category: data.category }),
        ...(defined(data.categorySubtitle) && {
          categorySubtitle: data.categorySubtitle,
        }),
        ...(defined(data.installCount) && {
          installCount: data.installCount,
        }),
        ...(defined(data.installCountLabel) && {
          installCountLabel: data.installCountLabel,
        }),
        ...(defined(data.reviewsCount) && {
          reviewsCount: data.reviewsCount,
        }),
        ...(defined(data.reviewsCountLabel) && {
          reviewsCountLabel: data.reviewsCountLabel,
        }),
        ...(defined(data.appSize) && { appSize: data.appSize }),
        ...(defined(data.appSizeLabel) && {
          appSizeLabel: data.appSizeLabel,
        }),
        ...(defined(data.ageLimit) && { ageLimit: data.ageLimit }),
        ...(defined(data.ageLimitLabel) && {
          ageLimitLabel: data.ageLimitLabel,
        }),
        ...(defined(data.verified) && { verified: data.verified }),
        ...(defined(data.iconUrl) && { iconUrl: data.iconUrl }),
        ...(defined(galleryUrls) && { galleryUrls }),
        ...(defined(data.geos) && { geos: data.geos }),
        // Empty string unbinds the config (turns cloaking off), mirroring the
        // bonusPresetId convention.
        ...(data.cloakConfigId !== undefined && {
          cloakConfigId: data.cloakConfigId || null,
        }),
        ...(data.pushScenarioId !== undefined && {
          pushConfigId: data.pushScenarioId || null,
        }),
        ...(defined(data.commentGenerationN) && {
          commentGenerationN: data.commentGenerationN,
        }),
        ...(defined(data.commentGenerationRating) && {
          commentGenerationRating: data.commentGenerationRating,
        }),
        ...(defined(data.commentGenerationPrompt) && {
          commentGenerationPrompt: data.commentGenerationPrompt,
        }),
        ...(data.domainId && { domainId: data.domainId }),
        ...(data.bonusPresetId !== undefined && {
          bonusPresetId: data.bonusPresetId || null,
        }),

        ...(defined(data.name) && {
          details: { update: { publicName: data.name } },
        }),
      };

      await tx.pwaApp.update({ where: { id }, data: updateData });

      if (data.tags) {
        await tx.pwaTag.deleteMany({ where: { pwaAppId: id } });
        await tx.pwaTag.createMany({
          data: data.tags.map((t) => ({ pwaAppId: id, text: t.text })),
        });
      }
      if (data.terms) {
        await tx.pwaTerm.deleteMany({ where: { pwaAppId: id } });
        await tx.pwaTerm.createMany({
          data: data.terms.map((t) => ({ pwaAppId: id, text: t.text })),
        });
      }

      // Advanced → Tracking Events: replace the PWA's pixel set (M2M). Only
      // touched when pixelIds is explicitly provided, so partial updates leave
      // the existing pixels intact.
      if (data.pixelIds !== undefined) {
        await tx.pwaPixel.deleteMany({ where: { pwaAppId: id } });
        if (data.pixelIds.length) {
          const app = await tx.pwaApp.findUniqueOrThrow({
            where: { id },
            select: { orgId: true },
          });
          const pixelTokenIds = await this.resolvePixelTokenIds(
            tx,
            data.pixelIds,
            app.orgId,
          );
          if (pixelTokenIds.length) {
            await tx.pwaPixel.createMany({
              data: pixelTokenIds.map((pixelTokenId) => ({
                pwaAppId: id,
                pixelTokenId,
              })),
              skipDuplicates: true,
            });
          }
        }
      }

      // Per-locale content + comments (translations[]). Falls back to the legacy
      // single-locale fields when translations aren't provided. Only touched
      // when the request actually carries content, so partial updates (e.g. just
      // rating) leave the existing locales intact.
      const translations: any[] = Array.isArray(data.translations)
        ? data.translations
        : [];
      if (
        !translations.length &&
        (data.name || data.description || data.comments)
      ) {
        translations.push({
          language: data.lang || undefined,
          isDefault: true,
          name: data.name,
          description: data.description,
          author: data.author,
          adsText: data.adsText,
          iconUrl: data.iconUrl,
          galleryUrls: this.resolveGalleryUrls(data),
          comments: data.comments,
        });
      }

      if (translations.length) {
        const defaultT =
          translations.find((t) => t.isDefault) ?? translations[0];

        // Replace all locale content (+ their comments) for the app.
        await tx.pwaComment.deleteMany({ where: { pwaAppId: id } });
        await tx.pwaContent.deleteMany({ where: { pwaAppId: id } });

        for (const t of translations) {
          const content = await tx.pwaContent.create({
            data: {
              pwaAppId: id,
              locale: t.language,
              title: t.name,
              description: t.description,
              author: t.author,
              adsText: t.adsText,
              iconUrl: t.iconUrl,
              galleryUrls: t.galleryUrls ?? [],
              isDefault: !!t.isDefault,
            },
          });
          const comments: any[] = t.comments ?? [];
          if (comments.length) {
            await tx.pwaComment.createMany({
              data: comments.map((c, i) => ({
                pwaAppId: id,
                contentId: content.id,
                author: c.author,
                text: c.text,
                rating: c.rating ?? null,
                date: c.date ?? null,
                order: c.order ?? i,
              })),
            });
          }
        }

        // Keep mainLocale + app-level mirror in sync with the default locale.
        await tx.pwaApp.update({
          where: { id },
          data: {
            ...(defaultT?.language ? { mainLocale: defaultT.language } : {}),
            ...(defaultT?.name
              ? {
                  name: defaultT.name,
                  details: { update: { publicName: defaultT.name } },
                }
              : {}),
            ...(defaultT?.author !== undefined
              ? { author: defaultT.author }
              : {}),
            ...(defaultT?.adsText !== undefined
              ? { adsText: defaultT.adsText }
              : {}),
            ...(defaultT?.iconUrl !== undefined
              ? { iconUrl: defaultT.iconUrl }
              : {}),
            ...(defaultT?.galleryUrls !== undefined
              ? { galleryUrls: defaultT.galleryUrls }
              : {}),
          },
        });
      }

      if (data.events) {
        const eventsConfig = this.mapEventsToProfile(data.events);
        await tx.pwaEventsProfile.upsert({
          where: { pwaAppId: id },
          create: { ...eventsConfig, pwaAppId: id },
          update: eventsConfig,
        });
      }

      return tx.pwaApp.findUniqueOrThrow({
        where: { id },
        include: appInclude,
      });
    });
  }

  async delete(id: string) {
    return this.prisma.$transaction(async (tx) => {
      await tx.pwaDetails.deleteMany({ where: { pwaAppId: id } });
      await tx.pwaContent.deleteMany({ where: { pwaAppId: id } });
      await tx.pwaEventsConfig.deleteMany({ where: { pwaAppId: id } });
      await tx.pwaVersion.deleteMany({ where: { pwaAppId: id } });

      // Unbind the domain but KEEP its owner (and team): the domain stays a
      // free, reusable domain owned by the same user. Nulling ownerId here
      // orphaned it — it then vanished from the owner's domain list, which
      // scopes unclaimed (teamless) domains by ownerId.
      await tx.domain.updateMany({
        where: { pwaAppId: id },
        data: { pwaAppId: null, status: "active" as any },
      });

      await tx.pwaSession.updateMany({
        where: { pwaAppId: id },
        data: { pwaAppId: null },
      });

      await tx.eventLog.updateMany({
        where: { pwaAppId: id },
        data: { pwaAppId: null },
      });

      await tx.cloak.updateMany({
        where: { pwaAppId: id },
        data: { pwaAppId: null },
      });

      return tx.pwaApp.delete({ where: { id } });
    });
  }

  async updateStatus(id: string, status: PwaAppStatus) {
    try {
      return await this.prisma.pwaApp.update({
        where: { id },
        data: { status: status as unknown as PwaStatus },
      });
    } catch (err: any) {
      if (
        err instanceof Prisma.PrismaClientKnownRequestError &&
        err.code === "P2025"
      ) {
        return null;
      }
      throw err;
    }
  }

  async deleteSafe(id: string) {
    try {
      return await this.delete(id);
    } catch (err: any) {
      if (
        err instanceof Prisma.PrismaClientKnownRequestError &&
        err.code === "P2025"
      ) {
        return null;
      }
      throw err;
    }
  }

  async findDomainById(domainId: string) {
    return this.prisma.domain.findUnique({ where: { id: domainId } });
  }

  // The split that currently holds this domain, if any. Deletes are soft while
  // PwaSplit.domainId is hard-`@unique`, so a deleted split keeps its row
  // forever — only a non-deleted one actually occupies the domain.
  async findActiveSplitForDomain(domainId: string) {
    return this.prisma.pwaSplit.findFirst({
      where: { domainId, isDeleted: false },
    });
  }

  async setDomainActive(domainId: string) {
    return this.prisma.domain.update({
      where: { id: domainId },
      data: {
        status: "active",
        ownerId: null,
        pwaAppId: null,
      },
    });
  }

  private mapEventsToProfile(events: string[] = []) {
    // Accept both camelCase ("firstOpen") and hyphenated ("first-open") tokens.
    const norm = new Set(
      (events ?? []).map((e) => e.toLowerCase().replace(/[-_]/g, "")),
    );
    return {
      viewContent: norm.has("viewcontent"),
      firstOpen: norm.has("firstopen"),
      reg: norm.has("reg"),
      sub: norm.has("sub"),
      dep: norm.has("dep"),
      redep: norm.has("redep"),
    };
  }
}
