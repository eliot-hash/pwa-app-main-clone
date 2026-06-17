import { Test, TestingModule } from "@nestjs/testing";
import { Logger } from "@nestjs/common";
import { AnalyticsCoreService } from "./analytics.core.service";
import { AnalyticsRepository } from "./analytics.repository";
import { PrismaService } from "@pwa/prisma";
import { EventType, LogStatus } from "@prisma/client";
import { ScopeType, UserPayload, ResourceAccessLevel } from "@pwa/shared";

const TEST_PREFIX = "analytics-spec";
const testPixelId = `${TEST_PREFIX}-pixel-001`;
const testCampaignId = `${TEST_PREFIX}-campaign-001`;
const testDomainId = `${TEST_PREFIX}-domain-001`;
const testApp1Id = `${TEST_PREFIX}-app-001`;
const testApp2Id = `${TEST_PREFIX}-app-002`;

// Scope-filtering fixtures. Statistics visibility follows PWA access, so the
// distinguishing ownership lives on the PWA (owner_id / team_id), not on the
// event. Four apps cover every owner×team combination.
const testTeamAId = `${TEST_PREFIX}-team-A`;
const testTeamBId = `${TEST_PREFIX}-team-B`;
const testUserAId = `${TEST_PREFIX}-user-A`;
const testUserBId = `${TEST_PREFIX}-user-B`;
const appOwnATeamA = `${TEST_PREFIX}-scope-ownA-teamA`;
const appOwnBTeamA = `${TEST_PREFIX}-scope-ownB-teamA`;
const appOwnATeamB = `${TEST_PREFIX}-scope-ownA-teamB`;
const appOwnBTeamB = `${TEST_PREFIX}-scope-ownB-teamB`;
const scopeAppIds = [appOwnATeamA, appOwnBTeamA, appOwnATeamB, appOwnBTeamB];

const accessAll = (level: ResourceAccessLevel): UserPayload["access"] => ({
  pwaAccess: level,
  pushesAccess: level,
  domainsAccess: level,
  usersAccess: level,
  tokensAccess: level,
  billingAccess: level,
});

const systemUser: UserPayload = {
  id: "system-user-id",
  email: "test@example.com",
  username: "test",
  scope: ScopeType.SYSTEM,
  contextId: "",
  access: accessAll(ResourceAccessLevel.Organization),
};

// CAMPAIGN-scope user: implicitly Organization on every resource,
// contextId is the campaignId.
const campaignOrgUser: UserPayload = {
  id: "campaign-user-id",
  email: "campaign@example.com",
  username: "campaign",
  scope: ScopeType.CAMPAIGN,
  contextId: testCampaignId,
  access: accessAll(ResourceAccessLevel.Organization),
};

// TEAM-scope user A, contextId is the teamId; Team-level PWA access.
const teamUserA: UserPayload = {
  id: testUserAId,
  email: "team-a@example.com",
  username: "team-a",
  scope: ScopeType.TEAM,
  contextId: testTeamAId,
  access: accessAll(ResourceAccessLevel.Team),
};

// Same user but with Own-level PWA access.
const ownUserA: UserPayload = {
  ...teamUserA,
  access: accessAll(ResourceAccessLevel.Own),
};

const noneUserA: UserPayload = {
  ...teamUserA,
  access: accessAll(ResourceAccessLevel.None),
};

describe("AnalyticsCoreService", () => {
  let service: AnalyticsCoreService;
  let prisma: PrismaService;

  beforeAll(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [AnalyticsCoreService, AnalyticsRepository, PrismaService],
    }).compile();

    service = module.get(AnalyticsCoreService);
    prisma = module.get(PrismaService);

    jest.spyOn(Logger.prototype, "debug").mockImplementation(() => {});
    jest.spyOn(Logger.prototype, "log").mockImplementation(() => {});
    jest.spyOn(Logger.prototype, "error").mockImplementation(() => {});

    await prisma.pixelToken.upsert({
      where: { id: testPixelId },
      update: {},
      create: { id: testPixelId, token: `${TEST_PREFIX}-token-unique-xyz` },
    });

    await prisma.campaign.upsert({
      where: { id: testCampaignId },
      update: {},
      create: {
        id: testCampaignId,
        name: `Analytics Spec Campaign ${testCampaignId}`,
      },
    });

    await prisma.domain.upsert({
      where: { id: testDomainId },
      update: {},
      create: { id: testDomainId, hostname: `${TEST_PREFIX}.example.com` },
    });

    // Owners and teams for scope-filtering fixtures
    await prisma.userProfile.upsert({
      where: { id: testUserAId },
      update: {},
      create: {
        id: testUserAId,
        username: `${TEST_PREFIX}-user-a`,
        scope: ScopeType.TEAM,
      },
    });
    await prisma.userProfile.upsert({
      where: { id: testUserBId },
      update: {},
      create: {
        id: testUserBId,
        username: `${TEST_PREFIX}-user-b`,
        scope: ScopeType.TEAM,
      },
    });
    await prisma.team.upsert({
      where: { id: testTeamAId },
      update: {},
      create: {
        id: testTeamAId,
        name: `${TEST_PREFIX}-team-a`,
        campaignId: testCampaignId,
      },
    });
    await prisma.team.upsert({
      where: { id: testTeamBId },
      update: {},
      create: {
        id: testTeamBId,
        name: `${TEST_PREFIX}-team-b`,
        campaignId: testCampaignId,
      },
    });

    await prisma.pwaApp.upsert({
      where: { id: testApp1Id },
      update: {},
      create: {
        id: testApp1Id,
        name: "Analytics Spec App 1",
        campaignId: testCampaignId,
        domainId: testDomainId,
      },
    });

    await prisma.pwaApp.upsert({
      where: { id: testApp2Id },
      update: {},
      create: {
        id: testApp2Id,
        name: "Analytics Spec App 2",
        campaignId: testCampaignId,
        domainId: testDomainId,
      },
    });

    // Scope apps — ownership carried on the PWA itself.
    //   ownA-teamA: owner A, team A
    //   ownB-teamA: owner B, team A
    //   ownA-teamB: owner A, team B (team-transfer: own app outside current team)
    //   ownB-teamB: owner B, team B
    const scopeApps: Array<{ id: string; ownerId: string; teamId: string }> = [
      { id: appOwnATeamA, ownerId: testUserAId, teamId: testTeamAId },
      { id: appOwnBTeamA, ownerId: testUserBId, teamId: testTeamAId },
      { id: appOwnATeamB, ownerId: testUserAId, teamId: testTeamBId },
      { id: appOwnBTeamB, ownerId: testUserBId, teamId: testTeamBId },
    ];
    for (const a of scopeApps) {
      await prisma.pwaApp.upsert({
        where: { id: a.id },
        update: {},
        create: {
          id: a.id,
          name: `Analytics Spec ${a.id}`,
          campaignId: testCampaignId,
          domainId: testDomainId,
          ownerId: a.ownerId,
          teamId: a.teamId,
        },
      });
    }

    const dayAgo = new Date("2026-04-19T12:00:00.000Z");
    const today = new Date("2026-04-20T12:00:00.000Z");

    await prisma.eventLog.createMany({
      skipDuplicates: true,
      data: [
        // App1 — ViewContent ×4 (2 today, 2 yesterday)
        {
          pixelId: testPixelId,
          eventType: EventType.ViewContent,
          eventId: `${TEST_PREFIX}-vc-1`,
          status: LogStatus.success,
          pwaAppId: testApp1Id,
          campaignId: testCampaignId,
          createdAt: today,
        },
        {
          pixelId: testPixelId,
          eventType: EventType.ViewContent,
          eventId: `${TEST_PREFIX}-vc-2`,
          status: LogStatus.success,
          pwaAppId: testApp1Id,
          campaignId: testCampaignId,
          createdAt: today,
        },
        {
          pixelId: testPixelId,
          eventType: EventType.ViewContent,
          eventId: `${TEST_PREFIX}-vc-3`,
          status: LogStatus.success,
          pwaAppId: testApp1Id,
          campaignId: testCampaignId,
          createdAt: dayAgo,
        },
        {
          pixelId: testPixelId,
          eventType: EventType.ViewContent,
          eventId: `${TEST_PREFIX}-vc-4`,
          status: LogStatus.success,
          pwaAppId: testApp1Id,
          campaignId: testCampaignId,
          createdAt: dayAgo,
        },
        // App1 — Lead ×3
        {
          pixelId: testPixelId,
          eventType: EventType.Lead,
          eventId: `${TEST_PREFIX}-lead-1`,
          status: LogStatus.success,
          pwaAppId: testApp1Id,
          campaignId: testCampaignId,
          createdAt: today,
        },
        {
          pixelId: testPixelId,
          eventType: EventType.Lead,
          eventId: `${TEST_PREFIX}-lead-2`,
          status: LogStatus.success,
          pwaAppId: testApp1Id,
          campaignId: testCampaignId,
          createdAt: today,
        },
        {
          pixelId: testPixelId,
          eventType: EventType.Lead,
          eventId: `${TEST_PREFIX}-lead-3`,
          status: LogStatus.success,
          pwaAppId: testApp1Id,
          campaignId: testCampaignId,
          createdAt: dayAgo,
        },
        // App1 — CompleteRegistration ×2
        {
          pixelId: testPixelId,
          eventType: EventType.CompleteRegistration,
          eventId: `${TEST_PREFIX}-reg-1`,
          status: LogStatus.success,
          pwaAppId: testApp1Id,
          campaignId: testCampaignId,
          createdAt: today,
        },
        {
          pixelId: testPixelId,
          eventType: EventType.CompleteRegistration,
          eventId: `${TEST_PREFIX}-reg-2`,
          status: LogStatus.success,
          pwaAppId: testApp1Id,
          campaignId: testCampaignId,
          createdAt: today,
        },
        // App1 — Purchase ×1
        {
          pixelId: testPixelId,
          eventType: EventType.Purchase,
          eventId: `${TEST_PREFIX}-pur-1`,
          status: LogStatus.success,
          pwaAppId: testApp1Id,
          campaignId: testCampaignId,
          createdAt: today,
        },
        // App2 — ViewContent ×2
        {
          pixelId: testPixelId,
          eventType: EventType.ViewContent,
          eventId: `${TEST_PREFIX}-app2-vc-1`,
          status: LogStatus.success,
          pwaAppId: testApp2Id,
          campaignId: testCampaignId,
          createdAt: today,
        },
        {
          pixelId: testPixelId,
          eventType: EventType.ViewContent,
          eventId: `${TEST_PREFIX}-app2-vc-2`,
          status: LogStatus.success,
          pwaAppId: testApp2Id,
          campaignId: testCampaignId,
          createdAt: today,
        },
        // One ViewContent per scope app.
        {
          pixelId: testPixelId,
          eventType: EventType.ViewContent,
          eventId: `${TEST_PREFIX}-scope-aa`,
          status: LogStatus.success,
          pwaAppId: appOwnATeamA,
          campaignId: testCampaignId,
          createdAt: today,
        },
        {
          pixelId: testPixelId,
          eventType: EventType.ViewContent,
          eventId: `${TEST_PREFIX}-scope-ba`,
          status: LogStatus.success,
          pwaAppId: appOwnBTeamA,
          campaignId: testCampaignId,
          createdAt: today,
        },
        {
          pixelId: testPixelId,
          eventType: EventType.ViewContent,
          eventId: `${TEST_PREFIX}-scope-ab`,
          status: LogStatus.success,
          pwaAppId: appOwnATeamB,
          campaignId: testCampaignId,
          createdAt: today,
        },
        {
          pixelId: testPixelId,
          eventType: EventType.ViewContent,
          eventId: `${TEST_PREFIX}-scope-bb`,
          status: LogStatus.success,
          pwaAppId: appOwnBTeamB,
          campaignId: testCampaignId,
          createdAt: today,
        },
      ],
    });
  });

  afterAll(async () => {
    await prisma.eventLog.deleteMany({
      where: { eventId: { startsWith: TEST_PREFIX } },
    });
    await prisma.pwaApp.deleteMany({
      where: { id: { in: [testApp1Id, testApp2Id, ...scopeAppIds] } },
    });
    await prisma.team.deleteMany({
      where: { id: { in: [testTeamAId, testTeamBId] } },
    });
    await prisma.userProfile.deleteMany({
      where: { id: { in: [testUserAId, testUserBId] } },
    });
    await prisma.domain.deleteMany({ where: { id: testDomainId } });
    await prisma.campaign.deleteMany({ where: { id: testCampaignId } });
    await prisma.pixelToken.deleteMany({ where: { id: testPixelId } });
    await prisma.$disconnect();
  });

  describe("getBatchAnalytics", () => {
    it("returns analytics for a single app with correct totals", async () => {
      const result = await service.getBatchAnalytics(
        { appIds: [testApp1Id] },
        systemUser,
      );

      expect(result.items).toHaveLength(1);
      const item = result.items[0];
      expect(item.appId).toBe(testApp1Id);
      expect(item.totalEvents).toBe(10);
      expect(item.viewContent).toBe(4);
      expect(item.lead).toBe(3);
      expect(item.completeRegistration).toBe(2);
      expect(item.purchase).toBe(1);
      expect(item.subscribe).toBe(0);
    });

    it("correctly computes ratios (clickToInstall, installToReg, regToDep)", async () => {
      const result = await service.getBatchAnalytics(
        { appIds: [testApp1Id] },
        systemUser,
      );
      const item = result.items[0];

      // clickToInstall = lead/viewContent*100 = 3/4*100 = 75
      expect(item.clickToInstall).toBe(75);
      // installToReg = completeRegistration/lead*100 = 2/3*100 = 66.67
      expect(item.installToReg).toBeCloseTo(66.67, 1);
      // regToDep = purchase/completeRegistration*100 = 1/2*100 = 50
      expect(item.regToDep).toBe(50);
    });

    it("returns zeros for an app without event_logs", async () => {
      const result = await service.getBatchAnalytics(
        { appIds: [testApp2Id] },
        systemUser,
      );

      // App2 has only ViewContent ×2 — other counters are zero.
      expect(result.items).toHaveLength(1);
      const item = result.items[0];
      expect(item.lead).toBe(0);
      expect(item.purchase).toBe(0);
      expect(item.clickToInstall).toBe(0);
    });

    it("returns analytics for several apps at once", async () => {
      const result = await service.getBatchAnalytics(
        { appIds: [testApp1Id, testApp2Id] },
        systemUser,
      );

      expect(result.items).toHaveLength(2);
      const app1 = result.items.find((i) => i.appId === testApp1Id)!;
      const app2 = result.items.find((i) => i.appId === testApp2Id)!;
      expect(app1.viewContent).toBe(4);
      expect(app2.viewContent).toBe(2);
    });

    it("filters by dateRange — returns only events within the range", async () => {
      const result = await service.getBatchAnalytics(
        {
          appIds: [testApp1Id],
          from: "2026-04-20",
          to: "2026-04-20",
        },
        systemUser,
      );

      const item = result.items[0];
      // today: ViewContent×2, Lead×2, CompleteRegistration×2, Purchase×1 = 7
      expect(item.totalEvents).toBe(7);
      expect(item.viewContent).toBe(2);
      expect(item.lead).toBe(2);
    });

    it("returns an empty array when appIds is empty", async () => {
      const result = await service.getBatchAnalytics(
        { appIds: [] },
        systemUser,
      );
      expect(result.items).toHaveLength(0);
    });

    // Statistics is shown only for the apps the user can access (PWA access).
    describe("scope filtering (inherited from PWA access)", () => {
      const appsOf = (r: { items: { appId: string }[] }) =>
        r.items.map((i) => i.appId).sort();

      it("Own — only apps the user owns", async () => {
        const result = await service.getBatchAnalytics(
          { appIds: scopeAppIds },
          ownUserA,
        );
        // owner A → ownA-teamA, ownA-teamB
        expect(appsOf(result)).toEqual([appOwnATeamA, appOwnATeamB].sort());
      });

      it("Team — apps of the user's team OR owned by the user (team-transfer)", async () => {
        const result = await service.getBatchAnalytics(
          { appIds: scopeAppIds },
          teamUserA,
        );
        // team A (ownA-teamA, ownB-teamA) + owned by A elsewhere (ownA-teamB)
        expect(appsOf(result)).toEqual(
          [appOwnATeamA, appOwnBTeamA, appOwnATeamB].sort(),
        );
      });

      it("Organization — every app in the campaign", async () => {
        const result = await service.getBatchAnalytics(
          { appIds: scopeAppIds },
          campaignOrgUser,
        );
        expect(appsOf(result)).toEqual([...scopeAppIds].sort());
      });

      it("None — throws without querying the DB", async () => {
        await expect(
          service.getBatchAnalytics({ appIds: scopeAppIds }, noneUserA),
        ).rejects.toThrow();
      });
    });
  });

  describe("getGlobalAnalytics", () => {
    const wideRange = { from: "2026-04-18", to: "2026-04-21" };

    it("returns correct totals across all event types", async () => {
      const result = await service.getGlobalAnalytics(
        { ...wideRange, pwaAppId: testApp1Id },
        systemUser,
      );

      expect(result.totals.viewContent).toBe(4);
      expect(result.totals.lead).toBe(3);
      expect(result.totals.completeRegistration).toBe(2);
      expect(result.totals.purchase).toBe(1);
      expect(result.totals.subscribe).toBe(0);
    });

    it("returns a timeline with day granularity when from !== to", async () => {
      const result = await service.getGlobalAnalytics(
        { ...wideRange, pwaAppId: testApp1Id },
        systemUser,
      );

      expect(Array.isArray(result.timeline)).toBe(true);
      expect(result.timeline.length).toBeGreaterThan(0);
      expect(() => new Date(result.timeline[0].date)).not.toThrow();
    });

    it("returns a timeline with hour granularity when from === to", async () => {
      const result = await service.getGlobalAnalytics(
        { from: "2026-04-20", to: "2026-04-20", pwaAppId: testApp1Id },
        systemUser,
      );

      expect(Array.isArray(result.timeline)).toBe(true);
      result.timeline.forEach((point) => {
        const d = new Date(point.date);
        expect(d.toISOString().startsWith("2026-04-20")).toBe(true);
      });
    });

    it("filters by pwaAppId — returns data for a single app only", async () => {
      const result = await service.getGlobalAnalytics(
        { ...wideRange, pwaAppId: testApp1Id },
        systemUser,
      );

      expect(result.totals.viewContent).toBe(4);
    });

    it("returns zero totals when there are no records in the range", async () => {
      const result = await service.getGlobalAnalytics(
        { from: "2020-01-01", to: "2020-01-02" },
        systemUser,
      );

      expect(result.totals.viewContent).toBe(0);
      expect(result.totals.lead).toBe(0);
      expect(result.totals.purchase).toBe(0);
    });

    it("CAMPAIGN scope sees data for the whole campaign", async () => {
      const result = await service.getGlobalAnalytics(
        wideRange,
        campaignOrgUser,
      );
      expect(result.totals.viewContent).toBeGreaterThanOrEqual(6);
    });

    it("topApps is sorted by viewContent DESC", async () => {
      const result = await service.getGlobalAnalytics(wideRange, systemUser);

      for (let i = 0; i < result.topApps.length - 1; i++) {
        expect(result.topApps[i].viewContent).toBeGreaterThanOrEqual(
          result.topApps[i + 1].viewContent,
        );
      }
    });

    // Global aggregates are restricted to the user's accessible apps.
    describe("scope filtering (inherited from PWA access)", () => {
      it("Own — totals only for apps the user owns", async () => {
        const result = await service.getGlobalAnalytics(wideRange, ownUserA);
        // ownA-teamA + ownA-teamB, 1 ViewContent each
        expect(result.totals.viewContent).toBe(2);
      });

      it("Team — apps of the team OR owned by the user (team-transfer)", async () => {
        const result = await service.getGlobalAnalytics(wideRange, teamUserA);
        // ownA-teamA + ownB-teamA + ownA-teamB
        expect(result.totals.viewContent).toBe(3);
      });

      it("Organization — at least every scope app in the campaign", async () => {
        const result = await service.getGlobalAnalytics(
          wideRange,
          campaignOrgUser,
        );
        expect(result.totals.viewContent).toBeGreaterThanOrEqual(4);
      });

      it("None — throws, aggregation is not executed", async () => {
        await expect(
          service.getGlobalAnalytics(wideRange, noneUserA),
        ).rejects.toThrow();
      });
    });
  });
});
