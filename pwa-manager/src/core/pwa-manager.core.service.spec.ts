import { Test, TestingModule } from "@nestjs/testing";
import { NotFoundException } from "@nestjs/common";
import { RpcException } from "@nestjs/microservices";
import { status } from "@grpc/grpc-js";
import { PwaManagerCoreService } from "./pwa-manager.core.service";
import { PwaManagerRepository } from "./pwa-manager.repository";
import { PwaSagaOrchestrator } from "./pwa-saga.orchestrator";
import { RouterCacheInvalidator } from "./router-cache.invalidator";
import {
  PrismaService,
  ScopeType as PrismaScopeType,
} from "../../../pwa-prisma/src";
import { ScopeType } from "../../../pwa-shared/src/types/org/roles/enums/scope.enum";

const mockSaga = {
  startPwaCreationSaga: jest.fn().mockResolvedValue(undefined),
  startPwaDeletionSaga: jest.fn().mockResolvedValue(undefined),
  releaseDomain: jest.fn().mockResolvedValue(undefined),
};

const mockRouterCache = {
  invalidateHost: jest.fn().mockResolvedValue(undefined),
};

const USER_ID = 'pwa-spec-user-core-001';
const CAMPAIGN_ID = 'pwa-spec-organization-core-001';
const DOMAIN_ID_A = 'pwa-spec-domain-a-001';
const DOMAIN_ID_B = 'pwa-spec-domain-b-001';

const userPayload = {
  id: USER_ID,
  scope: ScopeType.CAMPAIGN,
  contextId: CAMPAIGN_ID,
  username: "spec-pwa-user",
  email: "spec-pwa@test.com",
};

const baseCreateDto = {
  name: "Spec PWA App",
  domainId: DOMAIN_ID_A,
  lang: "en",
  description: "Test description",
  tags: [{ text: "sport" }],
  terms: [{ text: "agree" }],
  comments: [
    { author: "User", text: "Great app", rating: 5, date: "2024-01-01" },
  ],
  events: ["reg", "dep"],
  geos: ["UA", "US"],
  destinationUrl: "https://dest.example.com",
  productUrl: "https://product.example.com",
};

describe("PwaManagerCoreService — integration", () => {
  let service: PwaManagerCoreService;
  let prisma: PrismaService;
  let roleId: number;
  let createdAppId: string;

  beforeAll(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        PwaManagerCoreService,
        PwaManagerRepository,
        PrismaService,
        { provide: PwaSagaOrchestrator, useValue: mockSaga },
        { provide: RouterCacheInvalidator, useValue: mockRouterCache },
      ],
    }).compile();

    service = module.get(PwaManagerCoreService);
    prisma = module.get(PrismaService);

    // teardown any leftover state
    await prisma.organizationUser.deleteMany({ where: { orgId: CAMPAIGN_ID } });
    await prisma.organization.deleteMany({ where: { id: CAMPAIGN_ID } });
    await prisma.userProfile.deleteMany({ where: { id: USER_ID } });
    await prisma.role.deleteMany({
      where: { name: "Spec PWA Owner", scope: PrismaScopeType.CAMPAIGN },
    });

    const role = await prisma.role.create({
      data: {
        name: "Spec PWA Owner",
        scope: PrismaScopeType.CAMPAIGN,
        priority: 10,
      },
    });
    roleId = role.id;

    await prisma.userProfile.create({
      data: {
        id: USER_ID,
        username: "spec-pwa-user",
        email: "spec-pwa@test.com",
        scope: PrismaScopeType.CAMPAIGN,
        status: "active",
      },
    });

    await prisma.organization.create({ data: { id: CAMPAIGN_ID, name: 'Spec PWA Organization' } });

    await prisma.organizationUser.create({
      data: { userProfileId: USER_ID, orgId: CAMPAIGN_ID, roleId },
    });
  });

  afterAll(async () => {
    if (createdAppId) {
      await prisma.pwaApp.deleteMany({ where: { orgId: CAMPAIGN_ID } }).catch(() => {});
    }
    await prisma.pwaApp.deleteMany({ where: { orgId: CAMPAIGN_ID } }).catch(() => {});
    await prisma.organizationUser.deleteMany({ where: { orgId: CAMPAIGN_ID } }).catch(() => {});
    await prisma.organization.deleteMany({ where: { id: CAMPAIGN_ID } }).catch(() => {});
    await prisma.userProfile.deleteMany({ where: { id: USER_ID } }).catch(() => {});
    await prisma.role.deleteMany({ where: { id: roleId } }).catch(() => {});
    await prisma.$disconnect();
  });

  beforeEach(() => jest.clearAllMocks());

  // ─── createApp ────────────────────────────────────────────────────────────

  describe("createApp", () => {
    it("creates a PWA and returns response with id, config and empty domain", async () => {
      const result = await service.createApp(
        baseCreateDto as any,
        userPayload as any,
      );

      expect(result.id).toBeDefined();
      expect(result.name).toBe("Spec PWA App");
      expect(result.config).toBeDefined();
      expect(Array.isArray(result.config.translations)).toBe(true);
      expect(result.config.translations[0].name).toBe("Spec PWA App");
      expect(result.config.translations[0].isDefault).toBe(true);
      expect(result.config.tags).toEqual([{ text: "sport" }]);
      expect(result.config.geos).toEqual(["UA", "US"]);

      createdAppId = result.id;
    });

    it("generates VAPID keys and stores them", async () => {
      const app = await prisma.pwaApp.findFirst({
        where: { orgId: CAMPAIGN_ID, name: 'Spec PWA App' },
      });
      expect(app?.vapidPublicKey).toBeTruthy();
      expect(app?.vapidPrivateKey).toBeTruthy();
    });

    it("calls startPwaCreationSaga with the app id and domainId", async () => {
      expect(mockSaga.startPwaCreationSaga).toHaveBeenCalledWith(createdAppId, {
        domainId: DOMAIN_ID_A,
      });
    });

    it("throws INVALID_ARGUMENT when domainId is empty", async () => {
      await expect(
        service.createApp(
          { ...baseCreateDto, domainId: "" } as any,
          userPayload as any,
        ),
      ).rejects.toMatchObject({ error: { code: status.INVALID_ARGUMENT } });
    });

    it('throws when user is not linked to any organization', async () => {
      const unknownUser = { ...userPayload, id: 'unknown-user-id-000' };
      await expect(
        service.createApp(baseCreateDto as any, unknownUser as any),
      ).rejects.toThrow();
    });
  });

  // ─── findOne ──────────────────────────────────────────────────────────────

  describe("findOne", () => {
    it("returns the app by id with full config", async () => {
      const result = await service.findOne(createdAppId);
      expect(result.id).toBe(createdAppId);
      expect(result.config.translations[0].name).toBe("Spec PWA App");
    });

    it("throws NotFoundException for unknown id", async () => {
      await expect(service.findOne("non-existent-id-000")).rejects.toThrow(
        NotFoundException,
      );
    });
  });

  // ─── getStatuses ──────────────────────────────────────────────────────────

  describe("getStatuses", () => {
    it("returns statuses for known ids", async () => {
      const result = await service.getStatuses([createdAppId]);
      expect(result.items).toHaveLength(1);
      expect(result.items[0].id).toBe(createdAppId);
      expect(result.items[0].status).toBeDefined();
    });

    it("returns empty array for unknown ids", async () => {
      const result = await service.getStatuses(["unknown-id-000"]);
      expect(result.items).toHaveLength(0);
    });

    it("returns multiple statuses", async () => {
      const app2 = await service.createApp(
        { ...baseCreateDto, name: "Spec PWA App 2" } as any,
        userPayload as any,
      );
      const result = await service.getStatuses([createdAppId, app2.id]);
      expect(result.items).toHaveLength(2);
      await prisma.pwaApp.delete({ where: { id: app2.id } });
    });
  });

  // ─── getAllApps ────────────────────────────────────────────────────────────

  describe('getAllApps', () => {
    it('returns paginated list for organization user', async () => {
      const result = await service.getAllApps(
        { limit: 10, offset: 0 },
        undefined,
        userPayload as any,
      );
      expect(result.items.length).toBeGreaterThanOrEqual(1);
      expect(result.total).toBeGreaterThanOrEqual(1);
    });

    it("filters by name (case-insensitive)", async () => {
      const result = await service.getAllApps(
        { limit: 10, offset: 0 },
        { name: "spec pwa app" },
        userPayload as any,
      );
      expect(
        result.items.every((i: any) =>
          i.name.toLowerCase().includes("spec pwa app"),
        ),
      ).toBe(true);
    });

    it("filters by status", async () => {
      const result = await service.getAllApps(
        { limit: 10, offset: 0 },
        { status: "draft" as any },
        userPayload as any,
      );
      result.items.forEach((i: any) => expect(i.status).toBe("draft"));
    });

    it("filters by domain hostname", async () => {
      // Link a domain to the created app so the filter has something to match
      await prisma.domain.create({
        data: {
          id: "pwa-spec-domain-linked-001",
          hostname: "spec-filter-domain.example.com",
          pwaAppId: createdAppId,
        },
      });

      const result = await service.getAllApps(
        { limit: 10, offset: 0 },
        { domain: "spec-filter-domain" },
        userPayload as any,
      );

      expect(result.items.some((i: any) => i.id === createdAppId)).toBe(true);

      await prisma.domain.delete({
        where: { id: "pwa-spec-domain-linked-001" },
      });
    });

    it("paginates correctly", async () => {
      const page1 = await service.getAllApps(
        { limit: 1, offset: 0 },
        undefined,
        userPayload as any,
      );
      const page2 = await service.getAllApps(
        { limit: 1, offset: 1 },
        undefined,
        userPayload as any,
      );

      expect(page1.items).toHaveLength(1);
      if (page1.total > 1) {
        expect(page2.items[0]?.id).not.toBe(page1.items[0]?.id);
      }
    });
  });

  // ─── updateApp ────────────────────────────────────────────────────────────

  describe("updateApp", () => {
    it("updates app metadata and refreshes router cache when no domain change", async () => {
      // Same domain → no build step; router cache is refreshed when a hostname is found.
      const result = await service.updateApp(
        createdAppId,
        {
          name: "Spec PWA Updated",
          geos: ["BR"],
          tags: [{ text: "updated" }],
          terms: [],
          comments: [],
          events: ["reg"],
          domainId: DOMAIN_ID_A,
        } as any,
        userPayload as any,
      );

      expect(result.name).toBe("Spec PWA Updated");
      expect(result.config.geos).toEqual(["BR"]);
    });

    it("triggers domain swap saga when domainId changes", async () => {
      jest.clearAllMocks();

      await service.updateApp(
        createdAppId,
        {
          name: "Spec PWA Updated",
          domainId: DOMAIN_ID_B,
          tags: [],
          terms: [],
          comments: [],
          events: ["reg"],
        } as any,
        userPayload as any,
      );

      expect(mockSaga.releaseDomain).toHaveBeenCalledWith(DOMAIN_ID_A);
      expect(mockSaga.startPwaCreationSaga).toHaveBeenCalledWith(createdAppId, {
        domainId: DOMAIN_ID_B,
      });
    });

    it("throws NotFoundException for unknown id", async () => {
      await expect(
        service.updateApp(
          "non-existent-id",
          { name: "X", tags: [], terms: [], comments: [], events: [] } as any,
          userPayload as any,
        ),
      ).rejects.toThrow(NotFoundException);
    });
  });

  // ─── deleteApp ────────────────────────────────────────────────────────────

  describe("deleteApp", () => {
    it("deletes an app and calls deletion saga", async () => {
      const toDelete = await service.createApp(
        {
          ...baseCreateDto,
          name: "App To Delete",
          domainId: "delete-domain-001",
        } as any,
        userPayload as any,
      );

      // Link a domain so deletion saga is triggered
      await prisma.domain.create({
        data: {
          id: "pwa-spec-domain-del-001",
          hostname: "spec-delete.example.com",
          pwaAppId: toDelete.id,
        },
      });

      jest.clearAllMocks();

      const result = await service.deleteApp(toDelete.id);

      expect(result.success).toBe(true);
      expect(result.id).toBe(toDelete.id);
      expect(mockSaga.startPwaDeletionSaga).toHaveBeenCalledWith(
        toDelete.id,
        expect.objectContaining({ domain: "spec-delete.example.com" }),
      );

      const gone = await prisma.pwaApp.findUnique({
        where: { id: toDelete.id },
      });
      expect(gone).toBeNull();
    });

    it("throws NotFoundException for unknown id", async () => {
      await expect(service.deleteApp("non-existent-id-000")).rejects.toThrow(
        NotFoundException,
      );
    });
  });
});
