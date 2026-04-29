import { Test, TestingModule } from "@nestjs/testing";
import { Logger } from "@nestjs/common";
import { AnalyticsCoreService } from "./analytics.core.service";
import { AnalyticsRepository } from "./analytics.repository";
import { PrismaService } from "../../../pwa-prisma/src";
import { EventType, LogStatus } from "@prisma/client";
import { ScopeType } from "../../../pwa-shared/src/types/org/roles/enums/scope.enum";
import { UserPayload } from "../../../pwa-shared/src/types/auth/dto/user-payload.dto";
import { AccessLevel } from "../../../pwa-shared/src/types/org/sharing/enums/access.enum";

const TEST_PREFIX = "analytics-spec";
const testPixelId = `${TEST_PREFIX}-pixel-001`;
const testCampaignId = `${TEST_PREFIX}-campaign-001`;
const testDomainId = `${TEST_PREFIX}-domain-001`;
const testApp1Id = `${TEST_PREFIX}-app-001`;
const testApp2Id = `${TEST_PREFIX}-app-002`;

const systemUser: UserPayload = {
  id: "system-user-id",
  email: "test@example.com",
  username: "test",
  scope: ScopeType.SYSTEM,
  contextId: "",
  access: {
    statAccess: AccessLevel.Manage,
    finAccess: AccessLevel.Manage,
    logAccess: AccessLevel.Manage,
    usersAccess: AccessLevel.Manage,
    sharingAccess: AccessLevel.Manage,
  },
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
      create: { id: testCampaignId, name: `Analytics Spec Campaign ${testCampaignId}` },
    });

    await prisma.domain.upsert({
      where: { id: testDomainId },
      update: {},
      create: { id: testDomainId, hostname: `${TEST_PREFIX}.example.com` },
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

    const dayAgo = new Date("2026-04-19T12:00:00.000Z");
    const today = new Date("2026-04-20T12:00:00.000Z");

    await prisma.eventLog.createMany({
      skipDuplicates: true,
      data: [
        // App1 — ViewContent ×4 (2 today, 2 yesterday)
        { pixelId: testPixelId, eventType: EventType.ViewContent, eventId: `${TEST_PREFIX}-vc-1`, status: LogStatus.success, pwaAppId: testApp1Id, campaignId: testCampaignId, createdAt: today },
        { pixelId: testPixelId, eventType: EventType.ViewContent, eventId: `${TEST_PREFIX}-vc-2`, status: LogStatus.success, pwaAppId: testApp1Id, campaignId: testCampaignId, createdAt: today },
        { pixelId: testPixelId, eventType: EventType.ViewContent, eventId: `${TEST_PREFIX}-vc-3`, status: LogStatus.success, pwaAppId: testApp1Id, campaignId: testCampaignId, createdAt: dayAgo },
        { pixelId: testPixelId, eventType: EventType.ViewContent, eventId: `${TEST_PREFIX}-vc-4`, status: LogStatus.success, pwaAppId: testApp1Id, campaignId: testCampaignId, createdAt: dayAgo },
        // App1 — Lead ×3
        { pixelId: testPixelId, eventType: EventType.Lead, eventId: `${TEST_PREFIX}-lead-1`, status: LogStatus.success, pwaAppId: testApp1Id, campaignId: testCampaignId, createdAt: today },
        { pixelId: testPixelId, eventType: EventType.Lead, eventId: `${TEST_PREFIX}-lead-2`, status: LogStatus.success, pwaAppId: testApp1Id, campaignId: testCampaignId, createdAt: today },
        { pixelId: testPixelId, eventType: EventType.Lead, eventId: `${TEST_PREFIX}-lead-3`, status: LogStatus.success, pwaAppId: testApp1Id, campaignId: testCampaignId, createdAt: dayAgo },
        // App1 — CompleteRegistration ×2
        { pixelId: testPixelId, eventType: EventType.CompleteRegistration, eventId: `${TEST_PREFIX}-reg-1`, status: LogStatus.success, pwaAppId: testApp1Id, campaignId: testCampaignId, createdAt: today },
        { pixelId: testPixelId, eventType: EventType.CompleteRegistration, eventId: `${TEST_PREFIX}-reg-2`, status: LogStatus.success, pwaAppId: testApp1Id, campaignId: testCampaignId, createdAt: today },
        // App1 — Purchase ×1
        { pixelId: testPixelId, eventType: EventType.Purchase, eventId: `${TEST_PREFIX}-pur-1`, status: LogStatus.success, pwaAppId: testApp1Id, campaignId: testCampaignId, createdAt: today },
        // App2 — ViewContent ×2
        { pixelId: testPixelId, eventType: EventType.ViewContent, eventId: `${TEST_PREFIX}-app2-vc-1`, status: LogStatus.success, pwaAppId: testApp2Id, campaignId: testCampaignId, createdAt: today },
        { pixelId: testPixelId, eventType: EventType.ViewContent, eventId: `${TEST_PREFIX}-app2-vc-2`, status: LogStatus.success, pwaAppId: testApp2Id, campaignId: testCampaignId, createdAt: today },
      ],
    });
  });

  afterAll(async () => {
    await prisma.eventLog.deleteMany({
      where: { eventId: { startsWith: TEST_PREFIX } },
    });
    await prisma.pwaApp.deleteMany({ where: { id: { in: [testApp1Id, testApp2Id] } } });
    await prisma.domain.deleteMany({ where: { id: testDomainId } });
    await prisma.campaign.deleteMany({ where: { id: testCampaignId } });
    await prisma.pixelToken.deleteMany({ where: { id: testPixelId } });
    await prisma.$disconnect();
  });

  describe("getBatchAnalytics", () => {
    it("повертає analytics для одного app з правильними totals", async () => {
      const result = await service.getBatchAnalytics({ appIds: [testApp1Id] });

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

    it("правильно рахує ratios (clickToInstall, installToReg, regToDep)", async () => {
      const result = await service.getBatchAnalytics({ appIds: [testApp1Id] });
      const item = result.items[0];

      // clickToInstall = lead/viewContent*100 = 3/4*100 = 75
      expect(item.clickToInstall).toBe(75);
      // installToReg = completeRegistration/lead*100 = 2/3*100 = 66.67
      expect(item.installToReg).toBeCloseTo(66.67, 1);
      // regToDep = purchase/completeRegistration*100 = 1/2*100 = 50
      expect(item.regToDep).toBe(50);
    });

    it("повертає нулі для app без event_logs", async () => {
      const emptyAppId = "nonexistent-app-id-00099";
      const result = await service.getBatchAnalytics({ appIds: [emptyAppId] });

      expect(result.items).toHaveLength(1);
      const item = result.items[0];
      expect(item.totalEvents).toBe(0);
      expect(item.viewContent).toBe(0);
      expect(item.clickToInstall).toBe(0);
    });

    it("повертає analytics для кількох apps одночасно", async () => {
      const result = await service.getBatchAnalytics({
        appIds: [testApp1Id, testApp2Id],
      });

      expect(result.items).toHaveLength(2);
      const app1 = result.items.find((i) => i.appId === testApp1Id)!;
      const app2 = result.items.find((i) => i.appId === testApp2Id)!;
      expect(app1.viewContent).toBe(4);
      expect(app2.viewContent).toBe(2);
    });

    it("фільтрує по dateRange — повертає тільки події в діапазоні", async () => {
      const result = await service.getBatchAnalytics({
        appIds: [testApp1Id],
        from: "2026-04-20",
        to: "2026-04-20",
      });

      const item = result.items[0];
      // today: ViewContent×2, Lead×2, CompleteRegistration×2, Purchase×1 = 7
      expect(item.totalEvents).toBe(7);
      expect(item.viewContent).toBe(2);
      expect(item.lead).toBe(2);
    });

    it("повертає порожній масив якщо appIds порожній", async () => {
      const result = await service.getBatchAnalytics({ appIds: [] });
      expect(result.items).toHaveLength(0);
    });
  });

  describe("getGlobalAnalytics", () => {
    const wideRange = { from: "2026-04-18", to: "2026-04-21" };

    it("повертає правильні totals по всіх типах подій", async () => {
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

    it("повертає timeline з гранулярністю day коли from !== to", async () => {
      const result = await service.getGlobalAnalytics(
        { ...wideRange, pwaAppId: testApp1Id },
        systemUser,
      );

      expect(Array.isArray(result.timeline)).toBe(true);
      expect(result.timeline.length).toBeGreaterThan(0);
      expect(() => new Date(result.timeline[0].date)).not.toThrow();
    });

    it("повертає timeline з гранулярністю hour коли from === to", async () => {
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

    it("фільтрує по pwaAppId — повертає тільки дані для одного app", async () => {
      const result = await service.getGlobalAnalytics(
        { ...wideRange, pwaAppId: testApp1Id },
        systemUser,
      );

      expect(result.totals.viewContent).toBe(4);
    });

    it("повертає нульові totals коли немає записів у діапазоні", async () => {
      const result = await service.getGlobalAnalytics(
        { from: "2020-01-01", to: "2020-01-02" },
        systemUser,
      );

      expect(result.totals.viewContent).toBe(0);
      expect(result.totals.lead).toBe(0);
      expect(result.totals.purchase).toBe(0);
    });

    it("CAMPAIGN scope автоматично додає campaignId з contextId", async () => {
      const campaignUser: UserPayload = {
        ...systemUser,
        scope: ScopeType.CAMPAIGN,
        contextId: testCampaignId,
      };

      const result = await service.getGlobalAnalytics(wideRange, campaignUser);
      expect(result.totals.viewContent).toBeGreaterThanOrEqual(6);
    });

    it("topApps відсортований по viewContent DESC", async () => {
      const result = await service.getGlobalAnalytics(wideRange, systemUser);

      for (let i = 0; i < result.topApps.length - 1; i++) {
        expect(result.topApps[i].viewContent).toBeGreaterThanOrEqual(
          result.topApps[i + 1].viewContent,
        );
      }
    });
  });
});
