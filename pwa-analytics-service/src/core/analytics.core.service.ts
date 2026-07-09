import { Injectable } from "@nestjs/common";
import { AnalyticsRepository } from "./analytics.repository";
import { UserPayload } from "@pwa/shared";

@Injectable()
export class AnalyticsCoreService {
  constructor(private readonly repo: AnalyticsRepository) {}

  private tallyByType(rows: any[]) {
    const counts = {
      viewContent: 0,
      lead: 0,
      completeRegistration: 0,
      purchase: 0,
      subscribe: 0,
    };

    for (const stat of rows) {
      if (!stat.eventType) continue;
      switch (stat.eventType.toString()) {
        case "ViewContent":
          counts.viewContent = stat._count._all;
          break;
        case "Lead":
          counts.lead = stat._count._all;
          break;
        case "CompleteRegistration":
          counts.completeRegistration = stat._count._all;
          break;
        case "Purchase":
          counts.purchase = stat._count._all;
          break;
        case "Subscribe":
          counts.subscribe = stat._count._all;
          break;
      }
    }

    return counts;
  }

  private mapAnalytics(
    appId: string,
    stats: any[],
    totals: any[],
    errorStats: any[],
    dep: { pwaAppId: string; count: number }[],
    redep: { pwaAppId: string; count: number }[],
    depErrors: { pwaAppId: string; count: number }[],
    redepErrors: { pwaAppId: string; count: number }[],
    lastErrors: {
      pwaAppId: string;
      lastError: string | null;
      lastErrorAt: string | null;
    }[],
  ) {
    const totalEvents =
      totals.find((t) => t.pwaAppId === appId)?._count?._all || 0;

    const lastErrorRow = lastErrors.find((e) => e.pwaAppId === appId);

    const counts = this.tallyByType(stats.filter((s) => s.pwaAppId === appId));
    // Failed FB CAPI sends for non-purchase types (errorStats excludes Purchase;
    // purchase errors are split into dep/redep below). errors.purchase stays 0.
    const errors = this.tallyByType(
      errorStats.filter((s) => s.pwaAppId === appId),
    );

    const ratio = (a: number, b: number) =>
      b > 0 ? Math.round((a / b) * 10000) / 100 : 0;

    return {
      appId,
      totalEvents,
      ...counts,
      clickToInstall: ratio(counts.lead, counts.viewContent),
      installToReg: ratio(counts.completeRegistration, counts.lead),
      regToDep: ratio(counts.purchase, counts.completeRegistration),
      dep: dep.find((d) => d.pwaAppId === appId)?.count ?? 0,
      redep: redep.find((d) => d.pwaAppId === appId)?.count ?? 0,
      viewContentErrors: errors.viewContent,
      leadErrors: errors.lead,
      completeRegistrationErrors: errors.completeRegistration,
      subscribeErrors: errors.subscribe,
      depErrors: depErrors.find((d) => d.pwaAppId === appId)?.count ?? 0,
      redepErrors: redepErrors.find((d) => d.pwaAppId === appId)?.count ?? 0,
      lastError: lastErrorRow?.lastError ?? "",
      lastErrorAt: lastErrorRow?.lastErrorAt ?? "",
    };
  }

  async getBatchAnalytics(
    params: {
      appIds: string[];
      from?: string;
      to?: string;
    },
    user: UserPayload,
  ) {
    const { appIds, from, to } = params;

    if (!appIds || appIds.length === 0) {
      return { items: [] };
    }

    // Statistics is shown only for apps the user can access.
    const scope = await this.repo.resolvePwaStatsScope(user);
    const scopedAppIds =
      scope.mode === "all"
        ? appIds
        : appIds.filter((id) => scope.appIds.includes(id));

    if (scopedAppIds.length === 0) {
      return { items: [] };
    }

    const apps = await this.repo.findAppDomainIds(scopedAppIds);

    const parsedRange =
      from || to
        ? {
            from: from ? new Date(from) : undefined,
            to: to
              ? new Date(new Date(to).setHours(23, 59, 59, 999))
              : undefined,
          }
        : undefined;

    const {
      stats,
      totals,
      errorStats,
      dep,
      redep,
      depErrors,
      redepErrors,
      lastErrors,
    } = await this.repo.getBatchAnalytics(apps, parsedRange);

    return {
      items: scopedAppIds.map((appId) =>
        this.mapAnalytics(
          appId,
          stats,
          totals,
          errorStats,
          dep,
          redep,
          depErrors,
          redepErrors,
          lastErrors,
        ),
      ),
    };
  }

  async getGlobalAnalytics(
    params: {
      from: string;
      to: string;
      pwaAppId?: string;
      campaignId?: string;
      teamId?: string;
    },
    user: UserPayload,
  ) {
    const from = new Date(params.from);
    const to = new Date(new Date(params.to).setHours(23, 59, 59, 999));
    const granularity: "hour" | "day" =
      params.from === params.to ? "hour" : "day";

    const scope = await this.repo.resolvePwaStatsScope(user);

    const narrowCampaignId =
      scope.mode === "all" ? params.campaignId : undefined;
    const narrowTeamId = scope.mode === "all" ? params.teamId : undefined;

    const { totals, timeline, countries, topApps } =
      await this.repo.getGlobalAnalytics({
        from,
        to,
        granularity,
        scope,
        pwaAppId: params.pwaAppId,
        campaignId: narrowCampaignId,
        teamId: narrowTeamId,
      });

    return {
      totals: totals[0] ?? {
        viewContent: 0,
        lead: 0,
        completeRegistration: 0,
        purchase: 0,
        subscribe: 0,
      },
      timeline: timeline.map((point) => ({
        ...point,
        date: point.date.toISOString(),
      })),
      countries,
      topApps,
    };
  }
  async getPushAnalytics(params: {
    pwaAppId?: string;
    geo?: string;
    startDate?: string;
    endDate?: string;
  }) {
    return this.repo.getPushAnalytics({
      ...params,
      startDate: params.startDate ? new Date(params.startDate) : undefined,
      endDate: params.endDate ? new Date(params.endDate) : undefined,
    });
  }
}
