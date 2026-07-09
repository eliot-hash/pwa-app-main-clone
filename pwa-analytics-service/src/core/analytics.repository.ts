import { Injectable } from "@nestjs/common";
import { PrismaService, Prisma } from "@pwa/prisma";
import { buildScopeFilter, ResourceType, UserPayload } from "@pwa/shared";
import { PwaStatsScope, statsScopeToSql } from "../common/scope-filter";

@Injectable()
export class AnalyticsRepository {
  constructor(private readonly prisma: PrismaService) {}

  // Statistics visibility follows PWA access: resolve the set of apps the user
  // may see. SYSTEM (empty PWA filter) sees everything.
  async resolvePwaStatsScope(user: UserPayload): Promise<PwaStatsScope> {
    const where = buildScopeFilter(
      user,
      ResourceType.PWA,
    ) as Prisma.PwaAppWhereInput;
    if (Object.keys(where).length === 0) {
      return { mode: "all" };
    }
    const apps = await this.prisma.pwaApp.findMany({
      where,
      select: { id: true },
    });
    return { mode: "apps", appIds: apps.map((a) => a.id) };
  }

  async findAppDomainIds(appIds: string[]) {
    const apps = await this.prisma.pwaApp.findMany({
      where: { id: { in: appIds } },
      select: { id: true, domainId: true },
    });
    return apps.map((a) => ({ id: a.id, domainId: a.domainId ?? null }));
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

    const [
      statsByApp,
      totalsByApp,
      errorStatsByApp,
      depErrorsByApp,
      redepErrorsByApp,
      depByApp,
      redepByApp,
    ] = await Promise.all([
      this.prisma.eventLog.groupBy({
        by: ["pwaAppId", "eventType"],
        where: { pwaAppId: { in: appIds }, ...dateFilter },
        _count: { _all: true },
      }),
      this.prisma.eventLog.groupBy({
        by: ["pwaAppId"],
        where: { pwaAppId: { in: appIds }, ...dateFilter },
        _count: { _all: true },
      }),
      // Failed FB CAPI sends for the non-purchase types (errors are a subset of
      // the counts above). Purchase errors are split into dep/redep below, so
      // Purchase is excluded here to avoid computing a combined value we discard.
      this.prisma.eventLog.groupBy({
        by: ["pwaAppId", "eventType"],
        where: {
          pwaAppId: { in: appIds },
          status: "error",
          eventType: { not: "Purchase" },
          ...dateFilter,
        },
        _count: { _all: true },
      }),
      // dep = failed Purchase that is its session's first deposit.
      this.prisma.eventLog.groupBy({
        by: ["pwaAppId"],
        where: {
          pwaAppId: { in: appIds },
          eventType: "Purchase",
          status: "error",
          sessionAsFirstDep: { isNot: null },
          ...dateFilter,
        },
        _count: { _all: true },
      }),
      // redep = failed Purchase that is NOT a first deposit (repeat).
      this.prisma.eventLog.groupBy({
        by: ["pwaAppId"],
        where: {
          pwaAppId: { in: appIds },
          eventType: "Purchase",
          status: "error",
          sessionAsFirstDep: { is: null },
          ...dateFilter,
        },
        _count: { _all: true },
      }),
      // dep (successful) = first deposit that reached FB.
      this.prisma.eventLog.groupBy({
        by: ["pwaAppId"],
        where: {
          pwaAppId: { in: appIds },
          eventType: "Purchase",
          status: "success",
          sessionAsFirstDep: { isNot: null },
          ...dateFilter,
        },
        _count: { _all: true },
      }),
      // redep (successful) = repeat deposit that reached FB.
      this.prisma.eventLog.groupBy({
        by: ["pwaAppId"],
        where: {
          pwaAppId: { in: appIds },
          eventType: "Purchase",
          status: "success",
          sessionAsFirstDep: { is: null },
          ...dateFilter,
        },
        _count: { _all: true },
      }),
    ]);

    const [statsByDomain, totalsByDomain, errorStatsByDomain] =
      domainIds.length > 0
        ? await Promise.all([
            this.prisma.eventLog.groupBy({
              by: ["domainId", "eventType"],
              where: {
                domainId: { in: domainIds },
                pwaAppId: null,
                ...dateFilter,
              },
              _count: { _all: true },
            }),
            this.prisma.eventLog.groupBy({
              by: ["domainId"],
              where: {
                domainId: { in: domainIds },
                pwaAppId: null,
                ...dateFilter,
              },
              _count: { _all: true },
            }),
            this.prisma.eventLog.groupBy({
              by: ["domainId", "eventType"],
              where: {
                domainId: { in: domainIds },
                pwaAppId: null,
                status: "error",
                eventType: { not: "Purchase" },
                ...dateFilter,
              },
              _count: { _all: true },
            }),
          ])
        : [[], [], []];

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

    const mergedErrorStatsByDomain = errorStatsByDomain
      .filter((s) => s.domainId && domainToApp.has(s.domainId))
      .map((s) => ({
        pwaAppId: domainToApp.get(s.domainId!)!,
        eventType: s.eventType as any,
        _count: s._count,
      }));

    const statsMap = new Map<string, number>();
    for (const s of [
      ...statsByApp.filter((s) => s.pwaAppId),
      ...mergedStatsByDomain,
    ]) {
      const key = `${s.pwaAppId}:${s.eventType}`;
      statsMap.set(key, (statsMap.get(key) ?? 0) + s._count._all);
    }
    const stats = Array.from(statsMap.entries()).map(([key, count]) => {
      const sep = key.indexOf(":");
      return {
        pwaAppId: key.slice(0, sep),
        eventType: key.slice(sep + 1) as any,
        _count: { _all: count },
      };
    });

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

    const errorStatsMap = new Map<string, number>();
    for (const s of [
      ...errorStatsByApp.filter((s) => s.pwaAppId),
      ...mergedErrorStatsByDomain,
    ]) {
      const key = `${s.pwaAppId}:${s.eventType}`;
      errorStatsMap.set(key, (errorStatsMap.get(key) ?? 0) + s._count._all);
    }
    const errorStats = Array.from(errorStatsMap.entries()).map(
      ([key, count]) => {
        const sep = key.indexOf(":");
        return {
          pwaAppId: key.slice(0, sep),
          eventType: key.slice(sep + 1) as any,
          _count: { _all: count },
        };
      },
    );

    const toCountArray = (
      rows: { pwaAppId: string | null; _count: { _all: number } }[],
    ) =>
      rows
        .filter((r) => r.pwaAppId)
        .map((r) => ({ pwaAppId: r.pwaAppId!, count: r._count._all }));

    // Most recent FB error per app (any type) for the drill-down tooltip.
    const lastErrorRows = await this.prisma.$queryRaw<
      Array<{ pwaAppId: string; lastError: string | null; lastErrorAt: Date }>
    >(Prisma.sql`
      SELECT DISTINCT ON (pwa_app_id)
        pwa_app_id    AS "pwaAppId",
        response_data AS "lastError",
        created_at    AS "lastErrorAt"
      FROM event_logs
      WHERE status = 'error'
        AND pwa_app_id IN (${Prisma.join(appIds)})
        ${dateRange?.from ? Prisma.sql`AND created_at >= ${dateRange.from}` : Prisma.empty}
        ${dateRange?.to ? Prisma.sql`AND created_at <= ${dateRange.to}` : Prisma.empty}
      ORDER BY pwa_app_id, created_at DESC
    `);
    const lastErrors = lastErrorRows.map((r) => ({
      pwaAppId: r.pwaAppId,
      lastError: r.lastError,
      lastErrorAt: r.lastErrorAt ? r.lastErrorAt.toISOString() : null,
    }));

    return {
      stats,
      totals,
      errorStats,
      dep: toCountArray(depByApp),
      redep: toCountArray(redepByApp),
      depErrors: toCountArray(depErrorsByApp),
      redepErrors: toCountArray(redepErrorsByApp),
      lastErrors,
    };
  }

  async getGlobalAnalytics(params: {
    from: Date;
    to: Date;
    granularity: "hour" | "day";
    scope: PwaStatsScope;
    pwaAppId?: string;
    campaignId?: string;
    teamId?: string;
  }) {
    const { from, to, granularity, scope, pwaAppId, campaignId, teamId } =
      params;

    const truncUnit =
      granularity === "hour" ? Prisma.sql`'hour'` : Prisma.sql`'day'`;

    // Enforced scope filter — ANDed with any caller narrowing.
    const scopeSql = statsScopeToSql(scope);
    const scopeJoinSql = statsScopeToSql(scope, "el.");

    const conditions: Prisma.Sql[] = [
      Prisma.sql`created_at >= ${from}`,
      Prisma.sql`created_at <= ${to}`,
    ];
    if (pwaAppId) conditions.push(Prisma.sql`pwa_app_id = ${pwaAppId}`);
    if (campaignId) conditions.push(Prisma.sql`campaign_id = ${campaignId}`);
    if (teamId) conditions.push(Prisma.sql`team_id = ${teamId}`);
    if (scopeSql) conditions.push(scopeSql);
    const whereClause = Prisma.join(conditions, " AND ");

    const joinConditions: Prisma.Sql[] = [
      Prisma.sql`el.created_at >= ${from}`,
      Prisma.sql`el.created_at <= ${to}`,
    ];
    if (pwaAppId) joinConditions.push(Prisma.sql`el.pwa_app_id = ${pwaAppId}`);
    if (campaignId)
      joinConditions.push(Prisma.sql`el.campaign_id = ${campaignId}`);
    if (teamId) joinConditions.push(Prisma.sql`el.team_id = ${teamId}`);
    if (scopeJoinSql) joinConditions.push(scopeJoinSql);
    const joinWhereClause = Prisma.join(joinConditions, " AND ");

    const [totals, timeline, countries, topApps] = await Promise.all([
      this.prisma.$queryRaw<
        Array<{
          viewContent: number;
          lead: number;
          completeRegistration: number;
          purchase: number;
          subscribe: number;
        }>
      >`
        SELECT
          COUNT(*) FILTER (WHERE event_type = 'ViewContent')::int          AS "viewContent",
          COUNT(*) FILTER (WHERE event_type = 'Lead')::int                 AS "lead",
          COUNT(*) FILTER (WHERE event_type = 'CompleteRegistration')::int AS "completeRegistration",
          COUNT(*) FILTER (WHERE event_type = 'Purchase')::int             AS "purchase",
          COUNT(*) FILTER (WHERE event_type = 'Subscribe')::int            AS "subscribe"
        FROM event_logs
        WHERE ${whereClause}
      `,

      this.prisma.$queryRaw<
        Array<{
          date: Date;
          viewContent: number;
          lead: number;
          completeRegistration: number;
          purchase: number;
          subscribe: number;
        }>
      >`
        SELECT
          DATE_TRUNC(${truncUnit}, created_at) AS date,
          COUNT(*) FILTER (WHERE event_type = 'ViewContent')::int          AS "viewContent",
          COUNT(*) FILTER (WHERE event_type = 'Lead')::int                 AS "lead",
          COUNT(*) FILTER (WHERE event_type = 'CompleteRegistration')::int AS "completeRegistration",
          COUNT(*) FILTER (WHERE event_type = 'Purchase')::int             AS "purchase",
          COUNT(*) FILTER (WHERE event_type = 'Subscribe')::int            AS "subscribe"
        FROM event_logs
        WHERE ${whereClause}
        GROUP BY DATE_TRUNC(${truncUnit}, created_at)
        ORDER BY date ASC
      `,

      this.prisma.$queryRaw<
        Array<{
          countryId: string;
          name: string;
          viewContent: number;
          lead: number;
          completeRegistration: number;
          purchase: number;
          subscribe: number;
        }>
      >`
        SELECT
          c.code                                                             AS "countryId",
          c.name,
          COUNT(*) FILTER (WHERE el.event_type = 'ViewContent')::int          AS "viewContent",
          COUNT(*) FILTER (WHERE el.event_type = 'Lead')::int                 AS "lead",
          COUNT(*) FILTER (WHERE el.event_type = 'CompleteRegistration')::int AS "completeRegistration",
          COUNT(*) FILTER (WHERE el.event_type = 'Purchase')::int             AS "purchase",
          COUNT(*) FILTER (WHERE el.event_type = 'Subscribe')::int            AS "subscribe"
        FROM event_logs el
        JOIN countries c ON c.id = el.country_id
        WHERE el.country_id IS NOT NULL AND ${joinWhereClause}
        GROUP BY c.id, c.code, c.name
        ORDER BY "viewContent" DESC
      `,

      this.prisma.$queryRaw<
        Array<{
          pwaAppId: string;
          name: string;
          viewContent: number;
          lead: number;
          completeRegistration: number;
          purchase: number;
          subscribe: number;
        }>
      >`
        SELECT
          pa.id                                                              AS "pwaAppId",
          pa.name,
          COUNT(*) FILTER (WHERE el.event_type = 'ViewContent')::int          AS "viewContent",
          COUNT(*) FILTER (WHERE el.event_type = 'Lead')::int                 AS "lead",
          COUNT(*) FILTER (WHERE el.event_type = 'CompleteRegistration')::int AS "completeRegistration",
          COUNT(*) FILTER (WHERE el.event_type = 'Purchase')::int             AS "purchase",
          COUNT(*) FILTER (WHERE el.event_type = 'Subscribe')::int            AS "subscribe"
        FROM event_logs el
        JOIN pwa_apps pa ON pa.id = el.pwa_app_id
        WHERE el.pwa_app_id IS NOT NULL AND ${joinWhereClause}
        GROUP BY pa.id, pa.name
        ORDER BY "viewContent" DESC
        LIMIT 20
      `,
    ]);

    return { totals, timeline, countries, topApps };
  }
  async getPushAnalytics(params: {
    pwaAppId?: string;
    geo?: string;
    startDate?: Date;
    endDate?: Date;
  }) {
    const where: any = {};
    if (params.pwaAppId) where.pwaAppId = params.pwaAppId;
    if (params.geo) where.geo = params.geo;
    if (params.startDate || params.endDate) {
      where.scheduledForUtc = {};
      if (params.startDate) where.scheduledForUtc.gte = params.startDate;
      if (params.endDate) where.scheduledForUtc.lte = params.endDate;
    }

    const [totalSent, totalOpened, totalClicked, totalConverted] =
      await Promise.all([
        this.prisma.pushSendLog.count({
          where: { ...where, sentAt: { not: null } },
        }),
        this.prisma.pushSendLog.count({
          where: { ...where, openAt: { not: null } },
        }),
        this.prisma.pushSendLog.count({
          where: { ...where, clickAt: { not: null } },
        }),
        this.prisma.pushSendLog.count({
          where: { ...where, conversionAt: { not: null } },
        }),
      ]);

    const ctr = totalSent > 0 ? (totalClicked / totalSent) * 100 : 0;
    const openRate = totalSent > 0 ? (totalOpened / totalSent) * 100 : 0;

    return {
      totalSent,
      totalOpened,
      totalClicked,
      totalConverted,
      ctr: parseFloat(ctr.toFixed(2)),
      openRate: parseFloat(openRate.toFixed(2)),
    };
  }
}
