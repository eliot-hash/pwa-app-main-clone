import {
  Injectable,
  Logger,
  NotFoundException,
  Inject,
  forwardRef,
} from '@nestjs/common'
import { PwaManagerRepository } from './pwa-manager.repository'
import {
  CreateAppDto,
  UpdateAppDto,
  PaginationQueryDto,
  PwaAppFiltersQueryDto,
} from '../../../pwa-shared/src'
import { PwaSagaOrchestrator } from './pwa-saga.orchestrator'
import { UserPayload } from '../../../pwa-shared/src/types/auth/dto/user-payload.dto'
import { ScopeType } from '../../../pwa-shared/src/types/org/roles/enums/scope.enum'

@Injectable()
export class PwaManagerCoreService {
  private readonly logger = new Logger(PwaManagerCoreService.name)

  constructor(
    private readonly repo: PwaManagerRepository,
    @Inject(forwardRef(() => PwaSagaOrchestrator))
    private readonly sagaOrchestrator: PwaSagaOrchestrator,
  ) {}

  async createApp(data: CreateAppDto, user: UserPayload) {
    this.logger.log(`Creating PWA app record: ${data.name}`)

    const pwaApp = await this.repo.createApp(
      {
        ...data,
        ownerId: user.id,
        status: 'building' as any,
      },
      user.scope,
    )

    this.logger.log(`Starting Saga for PWA: ${pwaApp.id}`)

    await this.sagaOrchestrator.startPwaCreationSaga(pwaApp.id, {
      domainId: data.domainId,
    })
    return this.mapToResponse(pwaApp)
  }

  async findOne(id: string) {
    const app = await this.repo.findOne(id)
    if (!app) throw new NotFoundException(`App with ID ${id} not found`)
    return this.mapToResponse(app)
  }

  private mapAnalytics(appId: string, stats: any[], totals: any[]) {
    const totalEvents =
      totals.find((t) => t.pwaAppId === appId)?._count?._all || 0
    const appStats = stats.filter((s) => s.pwaAppId === appId)

    const counts = {
      viewContent: 0,
      lead: 0,
      completeRegistration: 0,
      purchase: 0,
      subscribe: 0,
    }

    for (const stat of appStats) {
      if (!stat.eventType) continue
      switch (stat.eventType.toString()) {
        case 'ViewContent':
          counts.viewContent = stat._count._all
          break
        case 'Lead':
          counts.lead = stat._count._all
          break
        case 'CompleteRegistration':
          counts.completeRegistration = stat._count._all
          break
        case 'Purchase':
          counts.purchase = stat._count._all
          break
        case 'Subscribe':
          counts.subscribe = stat._count._all
          break
      }
    }

    const ratio = (a: number, b: number) =>
      b > 0 ? Math.round((a / b) * 10000) / 100 : 0

    return {
      appId,
      totalEvents,
      ...counts,
      clickToInstall: ratio(counts.lead, counts.viewContent),
      installToReg: ratio(counts.completeRegistration, counts.lead),
      regToDep: ratio(counts.purchase, counts.completeRegistration),
    }
  }

  async getAllApps(
    pagination: PaginationQueryDto,
    filters: PwaAppFiltersQueryDto | undefined,
    user: UserPayload,
    dateRange?: { from?: string; to?: string },
  ) {
    const { items, total } = await this.repo.findAll(pagination, filters, user)

    const parsedRange =
      dateRange?.from || dateRange?.to
        ? {
            from: dateRange.from ? new Date(dateRange.from) : undefined,
            to: dateRange.to
              ? new Date(new Date(dateRange.to).setHours(23, 59, 59, 999))
              : undefined,
          }
        : undefined

    const { stats, totals } = await this.repo.getBatchAnalytics(
      items.map((item) => ({ id: item.id, domainId: item.domainId ?? null })),
      parsedRange,
    )

    return {
      items: items.map((item) => ({
        ...this.mapToResponse(item),
        analytics: this.mapAnalytics(item.id, stats, totals),
      })),
      total,
    }
  }

  async getGlobalAnalytics(
    params: {
      from: string
      to: string
      pwaAppId?: string
      campaignId?: string
      teamId?: string
    },
    user: UserPayload,
  ) {
    const from = new Date(params.from)
    const to = new Date(new Date(params.to).setHours(23, 59, 59, 999))
    const granularity: 'hour' | 'day' =
      params.from === params.to ? 'hour' : 'day'

    let campaignId = params.campaignId
    let teamId = params.teamId
    if (user.scope === ScopeType.CAMPAIGN && user.contextId) {
      campaignId = user.contextId
    } else if (user.scope === ScopeType.TEAM && user.contextId) {
      teamId = user.contextId
    }

    const {
      totalsRaw,
      timelineRaw,
      countriesRaw,
      countryRecords,
      topAppsRaw,
      appRecords,
    } = await this.repo.getGlobalAnalytics({
      from,
      to,
      granularity,
      pwaAppId: params.pwaAppId,
      campaignId,
      teamId,
    })

    const totals = {
      viewContent: 0,
      lead: 0,
      completeRegistration: 0,
      purchase: 0,
      subscribe: 0,
    }
    for (const stat of totalsRaw) {
      switch (stat.eventType?.toString()) {
        case 'ViewContent':
          totals.viewContent = stat._count._all
          break
        case 'Lead':
          totals.lead = stat._count._all
          break
        case 'CompleteRegistration':
          totals.completeRegistration = stat._count._all
          break
        case 'Purchase':
          totals.purchase = stat._count._all
          break
        case 'Subscribe':
          totals.subscribe = stat._count._all
          break
      }
    }

    const timelineMap = new Map<string, Record<string, number>>()
    for (const point of timelineRaw) {
      const key = point.date.toISOString()
      if (!timelineMap.has(key)) timelineMap.set(key, {})
      timelineMap.get(key)![point.eventType] = point.count
    }
    const timeline = [...timelineMap.entries()].map(([date, counts]) => ({
      date,
      viewContent: counts['ViewContent'] ?? 0,
      lead: counts['Lead'] ?? 0,
      completeRegistration: counts['CompleteRegistration'] ?? 0,
      purchase: counts['Purchase'] ?? 0,
      subscribe: counts['Subscribe'] ?? 0,
    }))

    const countryNameMap = new Map(
      countryRecords.map((c: any) => [c.id, c.name] as [string, string]),
    )
    const countryCodeMap = new Map(
      countryRecords.map((c: any) => [c.id, c.code.trim()] as [string, string]),
    )
    const countryMetricsMap = new Map<string, Record<string, number>>()
    for (const c of countriesRaw) {
      if (!c.countryId) continue
      if (!countryMetricsMap.has(c.countryId))
        countryMetricsMap.set(c.countryId, {})
      countryMetricsMap.get(c.countryId)![c.eventType] = c._count._all
    }
    const countries = Array.from(countryMetricsMap.entries())
      .map(([countryId, counts]) => ({
        countryId: countryCodeMap.get(countryId) ?? countryId,
        name: (countryNameMap.get(countryId) as string) ?? countryId,
        viewContent: counts['ViewContent'] ?? 0,
        lead: counts['Lead'] ?? 0,
        completeRegistration: counts['CompleteRegistration'] ?? 0,
        purchase: counts['Purchase'] ?? 0,
        subscribe: counts['Subscribe'] ?? 0,
      }))
      .filter((c) => c.viewContent + c.lead + c.completeRegistration + c.purchase + c.subscribe > 0)
      .sort((a, b) => b.viewContent - a.viewContent)

    const appNameMap = new Map(
      appRecords.map((a) => [a.id, a.name] as [string, string]),
    )
    const topAppsMap = new Map<
      string,
      {
        pwaAppId: string
        name: string
        viewContent: number
        lead: number
        completeRegistration: number
        purchase: number
        subscribe: number
      }
    >()
    for (const row of topAppsRaw) {
      if (!row.pwaAppId) continue
      if (!topAppsMap.has(row.pwaAppId)) {
        topAppsMap.set(row.pwaAppId, {
          pwaAppId: row.pwaAppId,
          name: appNameMap.get(row.pwaAppId) ?? '',
          viewContent: 0,
          lead: 0,
          completeRegistration: 0,
          purchase: 0,
          subscribe: 0,
        })
      }
      const app = topAppsMap.get(row.pwaAppId)!
      switch (row.eventType?.toString()) {
        case 'ViewContent':
          app.viewContent = row._count._all
          break
        case 'Lead':
          app.lead = row._count._all
          break
        case 'CompleteRegistration':
          app.completeRegistration = row._count._all
          break
        case 'Purchase':
          app.purchase = row._count._all
          break
        case 'Subscribe':
          app.subscribe = row._count._all
          break
      }
    }
    const topApps = [...topAppsMap.values()]
      .sort((a, b) => b.viewContent - a.viewContent)
      .slice(0, 20)

    return { totals, timeline, countries, topApps }
  }

  async updateApp(id: string, dto: UpdateAppDto) {
    const app = await this.repo.findOne(id)
    if (!app) throw new NotFoundException('App not found')

    const oldDomainId = app.domainId
    const newDomainId =
      dto.domainId && dto.domainId !== oldDomainId ? dto.domainId : null

    const updated = await this.repo.update(id, {
      ...dto,
      status: 'building' as any,
    })

    if (newDomainId) {
      // Domain changed: release old, bind new.
      // handleDomainBound will trigger the build automatically after binding.
      this.logger.log(
        `Domain swap for app ${id}: ${oldDomainId} → ${newDomainId}`,
      )
      if (oldDomainId) {
        await this.sagaOrchestrator.releaseDomain(oldDomainId)
      }
      await this.sagaOrchestrator.startPwaCreationSaga(updated.id, {
        domainId: newDomainId,
      })
    } else {
      // Same domain: resolve hostname, trigger rebuild directly.
      let hostname = updated.domains?.[0]?.hostname
      if (!hostname && updated.domainId) {
        const domain = await this.repo.findDomainById(updated.domainId)
        if (domain?.hostname) hostname = domain.hostname
      }
      if (hostname) {
        this.logger.log(
          `Triggering rebuild for app ${id} on domain ${hostname}`,
        )
        await this.sagaOrchestrator.startPwaRebuildSaga(
          updated.id,
          hostname,
          this.mapToConfig(updated),
        )
      } else {
        this.logger.warn(
          `No domain hostname found for app ${id} — rebuild skipped`,
        )
      }
    }

    return this.mapToResponse(updated)
  }

  async deleteApp(id: string) {
    const app = await this.repo.findOne(id)
    if (!app) throw new NotFoundException('App not found')

    const hostname = app.domains?.[0]?.hostname
    const domainId = app.domains?.[0]?.id

    await this.repo.delete(id)

    if (hostname) {
      this.logger.log(
        `Publishing delete event for app ${id} on domain ${hostname} via Saga`,
      )
      await this.sagaOrchestrator.startPwaDeletionSaga(id, {
        domain: hostname,
        domainId: domainId,
      })
    }

    return { success: true, id }
  }

  private mapProfileToEvents(profile: any): string[] {
    if (!profile) return []
    const events: string[] = []
    for (const [key, value] of Object.entries(profile)) {
      if (value === true) {
        events.push(key)
      }
    }
    return events
  }

  public mapToConfig(app: any) {
    const content =
      app.contents?.find((c: any) => c.locale === app.mainLocale) ||
      app.contents?.[0]
    return {
      name: app.name,
      description: content?.description || '',
      lang: app.mainLocale || 'en',
      tags: app.tags?.map((t: any) => ({ text: t.text })) || [],
      terms: app.terms?.map((t: any) => ({ text: t.text })) || [],
      comments:
        app.comments?.map((c: any) => ({
          author: c.author,
          text: c.text,
          rating: Number(c.rating) || 0,
          date: c.date || '',
        })) || [],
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
      cloak: app.selectedCloak
        ? this.mapCloakToConfig(app.selectedCloak)
        : null,
    }
  }

  public mapCloakToConfig(cloak: any) {
    if (!cloak) return null
    return {
      id: cloak.id,
      name: cloak.name,
      segments:
        cloak.segments?.map((s: any) => {
          const geo =
            typeof s.geo === 'string' ? s.geo : s.conditions?.geo || ''

          const segment: any = {
            name: s.name,
            geo: geo,
          }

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
            }))
          }

          return segment
        }) || [],
    }
  }

  private mapToResponse(app: any) {
    const domainObj = app.domains?.[0]
    const hostname = domainObj?.hostname || ''
    const domainId = domainObj?.id || ''

    return {
      id: app.id,
      name: app.name,
      domain: hostname,
      domainId,
      status: app.status,
      buildUrl: hostname
        ? `https://${hostname}?pixel_id=<your-pixel-id>&fbclid=<your-fb-clid>&utm_source=facebook&sub1=<your-sub>&offer_id=<your-offer-id>`
        : '',
      config: this.mapToConfig(app),
      campaignId: app.campaign?.id || '',
      campaignName: app.campaign?.name || '',
      teamId: app.team?.id,
      teamName: app.team?.name,
      destinationUrl: app.destinationUrl || '',
      productUrl: app.productUrl || '',
      ownerId:
        app.creatorCampaign?.userProfileId ||
        app.creatorTeam?.userProfileId ||
        '',
      ownerName:
        app.creatorCampaign?.profile?.username ||
        app.creatorTeam?.profile?.username ||
        '',
      cloakId: app.cloakId,
      geos: app.geos || [],
    }
  }
}
