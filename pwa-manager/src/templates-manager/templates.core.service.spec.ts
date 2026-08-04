import { Test, TestingModule } from "@nestjs/testing";
import { RpcException } from "@nestjs/microservices";
import { TemplatesCoreService } from "./templates.core.service";
import { TemplatesRepository } from "./templates.repository";
import { PwaManagerCoreService } from "../core/pwa-manager.core.service";
import { PwaManagerRepository } from "../core/pwa-manager.repository";
import { ScopeType } from "../../../pwa-shared/src/types/org/roles/enums/scope.enum";
import { ResourceAccessLevel } from "../../../pwa-shared/src";
import { UserPayload } from "../../../pwa-shared/src/types/auth/dto/user-payload.dto";

const USER_ID = "tpl-spec-user-001";
const CAMPAIGN_ID = "tpl-spec-organization-001";
const TEMPLATE_ID = "tpl-spec-template-001";
const PWA_ID = "tpl-spec-pwa-001";
const DOMAIN_ID = "tpl-spec-domain-001";

const access = (level: ResourceAccessLevel): UserPayload["access"] => ({
  pwaAccess: level,
  pushesAccess: level,
  domainsAccess: level,
  usersAccess: level,
  tokensAccess: level,
  billingAccess: level,
  templatesAccess: level,
});

const orgUser: UserPayload = {
  id: USER_ID,
  email: null,
  username: "tpl-spec",
  scope: ScopeType.CAMPAIGN,
  contextId: CAMPAIGN_ID,
  orgId: CAMPAIGN_ID,
  access: access(ResourceAccessLevel.Organization),
};

const templateConfig = {
  translations: [
    {
      language: "en",
      isDefault: true,
      name: "Classic Casino",
      description: "Slots-forward listing",
      iconUrl: "https://cdn.example.com/icon.webp",
      galleryUrls: ["https://cdn.example.com/s1.webp"],
      comments: [{ author: "A", text: "Nice", rating: 5, order: 0 }],
    },
  ],
  tags: [{ text: "casino" }],
  terms: [{ text: "T&C" }],
  events: ["reg", "dep"],
  lang: "en",
  category: "Casino",
  categorySubtitle: "Slots",
  rating: 4.8,
  reviewsCount: 1200,
  reviewsCountLabel: "1.2K",
  installCount: 52000,
  installCountLabel: "52K",
  appSize: 24,
  appSizeLabel: "24 MB",
  ageLimit: 18,
  ageLimitLabel: "18+",
  verified: true,
  geos: ["US", "GB"],
};

const templateRow = {
  id: TEMPLATE_ID,
  name: "Classic Casino",
  status: "published",
  category: "Casino",
  config: templateConfig,
  orgId: CAMPAIGN_ID,
  teamId: null,
  ownerId: USER_ID,
  isDeleted: false,
  createdAt: new Date("2026-01-01T00:00:00Z"),
  updatedAt: new Date("2026-01-01T00:00:00Z"),
  creatorCampaign: { profile: { username: "tpl-spec" } },
  creatorTeam: null,
};

const appRow = {
  id: PWA_ID,
  isDeleted: false,
  orgId: CAMPAIGN_ID,
  teamId: null,
  ownerId: USER_ID,
  mainLocale: "en",
  category: "Casino",
  categorySubtitle: "Slots",
  reviewsCountLabel: "1.2K",
  installCountLabel: "52K",
  appSizeLabel: "24 MB",
  ageLimitLabel: "18+",
};

describe("TemplatesCoreService — unit", () => {
  let service: TemplatesCoreService;

  const repo = {
    resolveCreatorContext: jest.fn(),
    create: jest.fn(),
    findAll: jest.fn(),
    findOne: jest.fn(),
    update: jest.fn(),
    softDelete: jest.fn(),
  };
  const pwaCore = {
    createApp: jest.fn(),
    mapToConfig: jest.fn(),
  };
  const pwaRepo = {
    findOne: jest.fn(),
    findDomainById: jest.fn(),
  };

  beforeEach(async () => {
    jest.clearAllMocks();
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        TemplatesCoreService,
        { provide: TemplatesRepository, useValue: repo },
        { provide: PwaManagerCoreService, useValue: pwaCore },
        { provide: PwaManagerRepository, useValue: pwaRepo },
      ],
    }).compile();
    service = module.get(TemplatesCoreService);
  });

  describe("createPwaFromTemplate", () => {
    it("composes CreateAppDto from template config + per-PWA fields and delegates to createApp", async () => {
      repo.findOne.mockResolvedValue(templateRow);
      pwaRepo.findDomainById.mockResolvedValue({ id: DOMAIN_ID, hostname: "x.app" });
      pwaCore.createApp.mockResolvedValue({ id: "new-pwa" });

      const result = await service.createPwaFromTemplate(
        {
          templateId: TEMPLATE_ID,
          domainId: DOMAIN_ID,
          destinationUrl: "https://dest.example.com",
          productUrl: "https://offer.example.com",
          pushScenarioId: "push-1",
          cloakConfigId: "cloak-config-1",
        },
        orgUser,
      );

      expect(result).toEqual({ id: "new-pwa" });
      expect(pwaCore.createApp).toHaveBeenCalledTimes(1);
      const [appDto, user] = pwaCore.createApp.mock.calls[0];
      expect(user).toBe(orgUser);
      // per-PWA fields come from the request
      expect(appDto.domainId).toBe(DOMAIN_ID);
      expect(appDto.destinationUrl).toBe("https://dest.example.com");
      expect(appDto.productUrl).toBe("https://offer.example.com");
      expect(appDto.pushScenarioId).toBe("push-1");
      expect(appDto.cloakConfigId).toBe("cloak-config-1");
      // listing is inherited from the template config
      expect(appDto.translations).toEqual(templateConfig.translations);
      expect(appDto.tags).toEqual(templateConfig.tags);
      expect(appDto.category).toBe("Casino");
      expect(appDto.geos).toEqual(["US", "GB"]);
      expect(appDto.verified).toBe(true);
    });

    it("applies the geos override when provided", async () => {
      repo.findOne.mockResolvedValue(templateRow);
      pwaRepo.findDomainById.mockResolvedValue({ id: DOMAIN_ID });
      pwaCore.createApp.mockResolvedValue({ id: "new-pwa" });

      await service.createPwaFromTemplate(
        { templateId: TEMPLATE_ID, domainId: DOMAIN_ID, geos: ["BR"] },
        orgUser,
      );
      expect(pwaCore.createApp.mock.calls[0][0].geos).toEqual(["BR"]);
    });

    it("throws NOT_FOUND when the template is not visible/absent", async () => {
      repo.findOne.mockResolvedValue(null);
      await expect(
        service.createPwaFromTemplate(
          { templateId: TEMPLATE_ID, domainId: DOMAIN_ID },
          orgUser,
        ),
      ).rejects.toBeInstanceOf(RpcException);
      expect(pwaCore.createApp).not.toHaveBeenCalled();
    });

    it("throws NOT_FOUND when the domain does not exist", async () => {
      repo.findOne.mockResolvedValue(templateRow);
      pwaRepo.findDomainById.mockResolvedValue(null);
      await expect(
        service.createPwaFromTemplate(
          { templateId: TEMPLATE_ID, domainId: "missing" },
          orgUser,
        ),
      ).rejects.toBeInstanceOf(RpcException);
      expect(pwaCore.createApp).not.toHaveBeenCalled();
    });
  });

  describe("createFromPwa", () => {
    beforeEach(() => {
      pwaRepo.findOne.mockResolvedValue(appRow);
      pwaCore.mapToConfig.mockReturnValue({
        translations: templateConfig.translations,
        domainId: DOMAIN_ID,
        pushScenarioId: "push-1",
        destinationUrl: "https://dest.example.com",
        productUrl: "https://offer.example.com",
        geos: ["US", "GB"],
        rating: 4.8,
        reviewsCount: 1200,
        installCount: 52000,
        ageLimit: 18,
        appSize: 24,
        verified: true,
        commentGenerationN: undefined,
        commentGenerationRating: undefined,
        commentGenerationPrompt: "",
        terms: [{ text: "T&C" }],
        tags: [{ text: "casino" }],
        events: ["reg", "dep"],
      });
      repo.resolveCreatorContext.mockResolvedValue({
        orgId: CAMPAIGN_ID,
        teamId: null,
        orgUserId: "cu-1",
        teamUserId: null,
      });
      repo.create.mockImplementation(async (data: any) => ({
        ...templateRow,
        ...data,
      }));
    });

    it("strips per-PWA fields and adds category/labels/lang to the snapshot", async () => {
      await service.createFromPwa(
        { pwaAppId: PWA_ID, name: "Quanti — Casino" },
        orgUser,
      );

      expect(repo.create).toHaveBeenCalledTimes(1);
      const [data, ownerId] = repo.create.mock.calls[0];
      expect(ownerId).toBe(USER_ID);
      expect(data.name).toBe("Quanti — Casino");
      expect(data.category).toBe("Casino");

      const config = data.config;
      expect(config.domainId).toBeUndefined();
      expect(config.pushScenarioId).toBeUndefined();
      expect(config.destinationUrl).toBeUndefined();
      expect(config.productUrl).toBeUndefined();

      expect(config.lang).toBe("en");
      expect(config.category).toBe("Casino");
      expect(config.categorySubtitle).toBe("Slots");
      expect(config.reviewsCountLabel).toBe("1.2K");
      expect(config.installCountLabel).toBe("52K");
      expect(config.appSizeLabel).toBe("24 MB");
      expect(config.ageLimitLabel).toBe("18+");
      expect(config.translations).toEqual(templateConfig.translations);
    });

    it("hides a foreign PWA from an Own-level team user", async () => {
      const teamUser: UserPayload = {
        ...orgUser,
        id: "another-user",
        scope: ScopeType.TEAM,
        contextId: "team-1",
        access: access(ResourceAccessLevel.Own),
      };
      await expect(
        service.createFromPwa({ pwaAppId: PWA_ID, name: "X" }, teamUser),
      ).rejects.toBeInstanceOf(RpcException);
      expect(repo.create).not.toHaveBeenCalled();
    });
  });

  describe("update", () => {
    const updatedData = () => repo.update.mock.calls[0][1];

    beforeEach(() => {
      repo.findOne.mockResolvedValue(templateRow);
      repo.update.mockResolvedValue(templateRow);
    });

    it("leaves the stored config alone when the request carries none", async () => {
      await service.update(TEMPLATE_ID, { name: "renamed" }, orgUser);

      expect(updatedData()).not.toHaveProperty("config");
      expect(updatedData()).not.toHaveProperty("category");
      expect(updatedData().name).toBe("renamed");
    });

    it("treats an absent proto message as no config, not as an empty one", async () => {
      await service.update(
        TEMPLATE_ID,
        { name: "renamed", config: null } as never,
        orgUser,
      );

      expect(updatedData()).not.toHaveProperty("config");
      expect(updatedData()).not.toHaveProperty("category");
    });

    it("replaces the config when one is sent", async () => {
      await service.update(
        TEMPLATE_ID,
        { config: { ...templateConfig, category: "Sport" } } as never,
        orgUser,
      );

      expect(updatedData().config).toMatchObject({ category: "Sport" });
      expect(updatedData().category).toBe("Sport");
    });

    it("clears the category when the new config has none", async () => {
      const { category: _category, ...withoutCategory } = templateConfig;

      await service.update(
        TEMPLATE_ID,
        { config: withoutCategory } as never,
        orgUser,
      );

      expect(updatedData().category).toBeNull();
    });
  });
});
