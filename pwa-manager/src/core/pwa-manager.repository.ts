import { Injectable } from "@nestjs/common";
import { PrismaService, Prisma, PwaStatus } from "../../../pwa-prisma/src";
import {
  CreateAppDto,
  UpdateAppDto,
  PaginationQueryDto,
  PwaAppStatus,
  PwaAppFiltersQueryDto,
} from "../../../pwa-shared/src";
import { UserPayload } from "../../../pwa-shared/src/types/auth/dto/user-payload.dto";
import { ScopeType } from "../../../pwa-shared/src/types/org/roles/enums/scope.enum";

const appInclude = {
  details: true,
  contents: true,
  tags: true,
  terms: true,
  comments: true,
  eventsProfile: true,
  campaign: { select: { id: true, name: true } },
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
  pushConfig: { select: { id: true, name: true } },
  selectedCloak: {
    include: {
      segments: {
        include: { branches: true },
      },
    },
  },
} satisfies Prisma.PwaAppInclude;

export type PwaAppWithRelations = Prisma.PwaAppGetPayload<{
  include: typeof appInclude;
}>;

@Injectable()
export class PwaManagerRepository {
  constructor(private readonly prisma: PrismaService) {}

  async getAnalytics(appId: string) {
    const stats = await this.prisma.eventLog.groupBy({
      by: ['eventType'],
      where: { pwaAppId: appId },
      _count: { _all: true },
    });

    const totalEvents = await this.prisma.eventLog.count({
      where: { pwaAppId: appId },
    });

    return { stats, totalEvents, appId };
  }

  async getBatchAnalytics(
    apps: { id: string; domainId: string | null }[],
    dateRange?: { from?: Date; to?: Date },
  ) {
    const appIds = apps.map((a) => a.id);
    const domainToApp = new Map(
      apps.filter((a) => a.domainId).map((a) => [a.domainId!, a.id]),
    );
    const domainIds = [...domainToApp.keys()];

    const dateFilter =
      dateRange?.from || dateRange?.to
        ? {
            createdAt: {
              ...(dateRange.from ? { gte: dateRange.from } : {}),
              ...(dateRange.to ? { lte: dateRange.to } : {}),
            },
          }
        : {};

    // Logs where pwaAppId is populated.
    const [statsByApp, totalsByApp] = await Promise.all([
      this.prisma.eventLog.groupBy({
        by: ['pwaAppId', 'eventType'],
        where: { pwaAppId: { in: appIds }, ...dateFilter },
        _count: { _all: true },
      }),
      this.prisma.eventLog.groupBy({
        by: ['pwaAppId'],
        where: { pwaAppId: { in: appIds }, ...dateFilter },
        _count: { _all: true },
      }),
    ]);

    // Logs where pwaAppId is null but domainId matches (old logs before the fix).
    const [statsByDomain, totalsByDomain] =
      domainIds.length > 0
        ? await Promise.all([
            this.prisma.eventLog.groupBy({
              by: ['domainId', 'eventType'],
              where: { domainId: { in: domainIds }, pwaAppId: null, ...dateFilter },
              _count: { _all: true },
            }),
            this.prisma.eventLog.groupBy({
              by: ['domainId'],
              where: { domainId: { in: domainIds }, pwaAppId: null, ...dateFilter },
              _count: { _all: true },
            }),
          ])
        : [[], []];

    // Merge domain-based results back to appId.
    const mergedStatsByDomain = statsByDomain
      .filter((s) => s.domainId && domainToApp.has(s.domainId))
      .map((s) => ({
        pwaAppId: domainToApp.get(s.domainId!)!,
        eventType: s.eventType as any,
        _count: s._count,
      }));

    const mergedTotalsByDomain = totalsByDomain
      .filter((s) => s.domainId && domainToApp.has(s.domainId))
      .map((s) => ({
        pwaAppId: domainToApp.get(s.domainId!)!,
        _count: s._count,
      }));

    // Aggregate stats by (pwaAppId, eventType) — no double-counting.
    const statsMap = new Map<string, number>();
    for (const s of [
      ...statsByApp.filter((s) => s.pwaAppId),
      ...mergedStatsByDomain,
    ]) {
      const key = `${s.pwaAppId}:${s.eventType}`;
      statsMap.set(key, (statsMap.get(key) ?? 0) + s._count._all);
    }
    const stats = Array.from(statsMap.entries()).map(([key, count]) => {
      const sep = key.indexOf(':');
      return {
        pwaAppId: key.slice(0, sep),
        eventType: key.slice(sep + 1) as any,
        _count: { _all: count },
      };
    });

    // Aggregate totals by pwaAppId.
    const totalsMap = new Map<string, number>();
    for (const t of [
      ...totalsByApp.filter((t) => t.pwaAppId),
      ...mergedTotalsByDomain,
    ]) {
      const id = t.pwaAppId!;
      totalsMap.set(id, (totalsMap.get(id) ?? 0) + t._count._all);
    }
    const totals = Array.from(totalsMap.entries()).map(([pwaAppId, count]) => ({
      pwaAppId,
      _count: { _all: count },
    }));

    return { stats, totals };
  }

  async getGlobalAnalytics(params: {
    from: Date;
    to: Date;
    granularity: 'hour' | 'day';
    pwaAppId?: string;
    campaignId?: string;
    teamId?: string;
  }) {
    const { from, to, granularity, pwaAppId, campaignId, teamId } = params;

    const truncUnit = Prisma.raw(`'${granularity}'`);

    const conditions: Prisma.Sql[] = [
      Prisma.sql`created_at >= ${from}`,
      Prisma.sql`created_at <= ${to}`,
    ];
    if (pwaAppId) conditions.push(Prisma.sql`pwa_app_id = ${pwaAppId}`);
    if (campaignId) conditions.push(Prisma.sql`campaign_id = ${campaignId}`);
    if (teamId) conditions.push(Prisma.sql`team_id = ${teamId}`);
    const whereClause = Prisma.join(conditions, ' AND ');

    const joinConditions: Prisma.Sql[] = [
      Prisma.sql`el.created_at >= ${from}`,
      Prisma.sql`el.created_at <= ${to}`,
    ];
    if (pwaAppId) joinConditions.push(Prisma.sql`el.pwa_app_id = ${pwaAppId}`);
    if (campaignId) joinConditions.push(Prisma.sql`el.campaign_id = ${campaignId}`);
    if (teamId) joinConditions.push(Prisma.sql`el.team_id = ${teamId}`);
    const joinWhereClause = Prisma.join(joinConditions, ' AND ');

    const [totals, timeline, countries, topApps] = await Promise.all([
      this.prisma.$queryRaw<Array<{
        viewContent: number;
        lead: number;
        completeRegistration: number;
        purchase: number;
        subscribe: number;
      }>>`
        SELECT
          COUNT(*) FILTER (WHERE event_type = 'ViewContent')::int       AS "viewContent",
          COUNT(*) FILTER (WHERE event_type = 'Lead')::int               AS "lead",
          COUNT(*) FILTER (WHERE event_type = 'CompleteRegistration')::int AS "completeRegistration",
          COUNT(*) FILTER (WHERE event_type = 'Purchase')::int           AS "purchase",
          COUNT(*) FILTER (WHERE event_type = 'Subscribe')::int          AS "subscribe"
        FROM event_logs
        WHERE ${whereClause}
      `,

      this.prisma.$queryRaw<Array<{
        date: Date;
        viewContent: number;
        lead: number;
        completeRegistration: number;
        purchase: number;
        subscribe: number;
      }>>`
        SELECT
          DATE_TRUNC(${truncUnit}, created_at) AS date,
          COUNT(*) FILTER (WHERE event_type = 'ViewContent')::int       AS "viewContent",
          COUNT(*) FILTER (WHERE event_type = 'Lead')::int               AS "lead",
          COUNT(*) FILTER (WHERE event_type = 'CompleteRegistration')::int AS "completeRegistration",
          COUNT(*) FILTER (WHERE event_type = 'Purchase')::int           AS "purchase",
          COUNT(*) FILTER (WHERE event_type = 'Subscribe')::int          AS "subscribe"
        FROM event_logs
        WHERE ${whereClause}
        GROUP BY DATE_TRUNC(${truncUnit}, created_at)
        ORDER BY date ASC
      `,

      this.prisma.$queryRaw<Array<{
        countryId: string;
        name: string;
        viewContent: number;
        lead: number;
        completeRegistration: number;
        purchase: number;
        subscribe: number;
      }>>`
        SELECT
          c.code                                                           AS "countryId",
          c.name,
          COUNT(*) FILTER (WHERE el.event_type = 'ViewContent')::int       AS "viewContent",
          COUNT(*) FILTER (WHERE el.event_type = 'Lead')::int               AS "lead",
          COUNT(*) FILTER (WHERE el.event_type = 'CompleteRegistration')::int AS "completeRegistration",
          COUNT(*) FILTER (WHERE el.event_type = 'Purchase')::int           AS "purchase",
          COUNT(*) FILTER (WHERE el.event_type = 'Subscribe')::int          AS "subscribe"
        FROM event_logs el
        JOIN countries c ON c.id = el.country_id
        WHERE el.country_id IS NOT NULL AND ${joinWhereClause}
        GROUP BY c.id, c.code, c.name
        ORDER BY "viewContent" DESC
      `,

      this.prisma.$queryRaw<Array<{
        pwaAppId: string;
        name: string;
        viewContent: number;
        lead: number;
        completeRegistration: number;
        purchase: number;
        subscribe: number;
      }>>`
        SELECT
          pa.id                                                            AS "pwaAppId",
          pa.name,
          COUNT(*) FILTER (WHERE el.event_type = 'ViewContent')::int       AS "viewContent",
          COUNT(*) FILTER (WHERE el.event_type = 'Lead')::int               AS "lead",
          COUNT(*) FILTER (WHERE el.event_type = 'CompleteRegistration')::int AS "completeRegistration",
          COUNT(*) FILTER (WHERE el.event_type = 'Purchase')::int           AS "purchase",
          COUNT(*) FILTER (WHERE el.event_type = 'Subscribe')::int          AS "subscribe"
        FROM event_logs el
        JOIN pwa_apps pa ON pa.id = el.pwa_app_id
        WHERE el.pwa_app_id IS NOT NULL AND ${joinWhereClause}
        GROUP BY pa.id, pa.name
        ORDER BY "viewContent" DESC
      `,
    ]);

    return { totals, timeline, countries, topApps };
  }

  async createApp(data: CreateAppDto, scope: ScopeType) {
    const eventsConfig = this.mapEventsToProfile(data.events);

    let campaignId: string;
    let campaignUserId: string | null = null;
    let teamUserId: string | null = null;
    let teamId: string | null = null;

    if (scope === ScopeType.TEAM) {
      const teamUser = await this.prisma.teamUser.findUnique({
        where: { userProfileId: data.ownerId },
        include: { team: { select: { campaignId: true } } },
      });
      if (!teamUser) {
        throw new Error("User is not linked to any team");
      }
      campaignId = teamUser.team.campaignId;
      teamId = teamUser.teamId;
      teamUserId = teamUser.id;
    } else {
      const campaignUser = await this.prisma.campaignUser.findUnique({
        where: { userProfileId: data.ownerId },
        select: { campaignId: true, id: true },
      });
      if (!campaignUser) {
        throw new Error("User is not linked to any campaign");
      }
      campaignId = campaignUser.campaignId;
      campaignUserId = campaignUser.id;
    }

    return this.prisma.$transaction(async (tx) => {
      const pwaApp = await tx.pwaApp.create({
        data: {
          name: data.name,
          status: data.status || PwaAppStatus.BUILDING,
          mainLocale: data.lang,
          domainId: data.domainId,
          destinationUrl: data.destinationUrl,
          productUrl: data.productUrl,
          author: data.author,
          rating: data.rating,

          adsText: data.adsText,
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

          iconUrl: data.iconUrl,
          galleryUrls: data.galleryUrls || [],

          ownerId: data.ownerId,
          campaignId: campaignId,
          cloakId: data.cloakId || null,
          ...(teamId ? { teamId } : {}),

          ...(campaignUserId ? { createdByCampaignUserId: campaignUserId } : {}),
          ...(teamUserId ? { createdByTeamUserId: teamUserId } : {}),

          geos: data.geos || [],

          pushConfigId: (data as any).pushConfigId || null,
          vapidPublicKey: (data as any).vapidPublicKey || null,
          vapidPrivateKey: (data as any).vapidPrivateKey || null,
          vapidSubject: (data as any).vapidSubject || null,

          details: { create: { publicName: data.name } },
          contents: {
            create: {
              locale: data.lang,
              title: data.name,
              description: data.description,
            },
          },
          tags: { create: data.tags.map((t) => ({ text: t.text })) },
          terms: { create: data.terms.map((t) => ({ text: t.text })) },
          comments: {
            create: data.comments.map((c) => ({
              author: c.author,
              text: c.text,
              rating: c.rating,
              date: c.date,
            })),
          },
          eventsProfile: { create: eventsConfig },
        },
        include: appInclude,
      });

      return pwaApp;
    });
  }

  async findOne(id: string) {
    return this.prisma.pwaApp.findUnique({
      where: { id },
      include: appInclude,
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

    if (user) {
      if (user.scope === ScopeType.CAMPAIGN && user.contextId) {
        where.campaignId = user.contextId;
      } else if (user.scope === ScopeType.TEAM && user.contextId) {
        const team = await this.prisma.team.findUnique({
          where: { id: user.contextId },
          select: {
            campaignId: true,
            teamLead: { select: { userProfileId: true } },
          },
        });

        const isTeamLead = team?.teamLead?.userProfileId === user.id;

        if (isTeamLead) {
          where.OR = [
            { teamId: user.contextId },
            ...(team ? [{ campaignId: team.campaignId, teamId: null }] : []),
          ];
        } else {
          where.OR = [
            { teamId: user.contextId, ownerId: user.id },
            ...(team
              ? [{ campaignId: team.campaignId, teamId: null, ownerId: user.id }]
              : []),
          ];
        }
      }
    }

    if (filters?.status) {
      where.status = filters.status as PwaAppStatus.PUBLISHED;
    }

    if (filters?.campaignId) {
      where.campaignId = filters.campaignId;
    }

    if (filters?.ownerName) {
      where.OR = [
        ...(where.OR || []),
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
      ];
    }

    if (filters?.campaignName) {
      where.campaign = {
        name: { contains: filters.campaignName, mode: "insensitive" },
      };
    }

    if (filters?.teamName) {
      where.team = {
        name: { contains: filters.teamName, mode: "insensitive" },
      };
    }

    if (filters?.ownerId) {
      where.OR = [
        ...(where.OR || []),
        { creatorCampaign: { userProfileId: filters.ownerId } },
        { creatorTeam: { userProfileId: filters.ownerId } },
      ];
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

      await tx.pwaApp.update({
        where: { id },
        data: {
          ...(defined(data.name)              && { name: data.name }),
          ...(defined(data.status)            ? { status: data.status as any } : { status: PwaAppStatus.PUBLISHED }),
          ...(defined(data.lang)              && { mainLocale: data.lang }),
          ...(defined(data.destinationUrl)    && { destinationUrl: data.destinationUrl }),
          ...(defined(data.productUrl)        && { productUrl: data.productUrl }),
          ...(defined(data.author)            && { author: data.author }),
          ...(defined(data.rating)            && { rating: data.rating }),
          ...(defined(data.adsText)           && { adsText: data.adsText }),
          ...(defined(data.category)          && { category: data.category }),
          ...(defined(data.categorySubtitle)  && { categorySubtitle: data.categorySubtitle }),
          ...(defined(data.installCount)      && { installCount: data.installCount }),
          ...(defined(data.installCountLabel) && { installCountLabel: data.installCountLabel }),
          ...(defined(data.reviewsCount)      && { reviewsCount: data.reviewsCount }),
          ...(defined(data.reviewsCountLabel) && { reviewsCountLabel: data.reviewsCountLabel }),
          ...(defined(data.appSize)           && { appSize: data.appSize }),
          ...(defined(data.appSizeLabel)      && { appSizeLabel: data.appSizeLabel }),
          ...(defined(data.ageLimit)          && { ageLimit: data.ageLimit }),
          ...(defined(data.ageLimitLabel)     && { ageLimitLabel: data.ageLimitLabel }),
          ...(defined(data.iconUrl)           && { iconUrl: data.iconUrl }),
          ...(defined(data.galleryUrls)       && { galleryUrls: data.galleryUrls }),
          ...(defined(data.geos)              && { geos: data.geos }),
          ...(data.cloakId !== undefined      && { cloakId: data.cloakId || null }),
          ...(data.domainId                   && { domainId: data.domainId }),

          ...(defined(data.name) && { details: { update: { publicName: data.name } } }),
        },
      });

      if (data.description || data.name) {
        await tx.pwaContent.updateMany({
          where: { pwaAppId: id, locale: data.lang },
          data: { description: data.description, title: data.name },
        });
      }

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
      if (data.comments) {
        await tx.pwaComment.deleteMany({ where: { pwaAppId: id } });
        await tx.pwaComment.createMany({
          data: data.comments.map((c) => ({
            pwaAppId: id,
            author: c.author,
            text: c.text,
            rating: c.rating,
            date: c.date,
          })),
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

      await tx.domain.updateMany({
        where: { pwaAppId: id },
        data: { pwaAppId: null, ownerId: null, status: "active" as any },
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
      if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2025") {
        return null;
      }
      throw err;
    }
  }

  async deleteSafe(id: string) {
    try {
      return await this.delete(id);
    } catch (err: any) {
      if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2025") {
        return null;
      }
      throw err;
    }
  }

  async findDomainById(domainId: string) {
    return this.prisma.domain.findUnique({ where: { id: domainId } });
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
    return {
      viewContent: events.includes("viewContent"),
      firstOpen: events.includes("firstOpen"),
      reg: events.includes("reg"),
      sub: events.includes("sub"),
      dep: events.includes("dep"),
      redep: events.includes("redep"),
    };
  }
}
