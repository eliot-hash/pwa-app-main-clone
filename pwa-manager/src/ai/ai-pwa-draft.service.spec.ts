import { RpcException } from "@nestjs/microservices";
import { AiPwaDraftService, DraftAppFromImageInput } from "./ai-pwa-draft.service";
import { AiServiceClient } from "./ai-service.client";
import { PwaManagerRepository } from "../core/pwa-manager.repository";
import { UserPayload } from "../../../pwa-shared/src/types/auth/dto/user-payload.dto";
import { ScopeType } from "../../../pwa-shared/src/types/org/roles/enums/scope.enum";

const user = {
  id: "user-1",
  email: "u@test.com",
  username: "u",
  scope: ScopeType.CAMPAIGN,
  contextId: "org-1",
  orgId: "org-1",
} as UserPayload;

const baseInput = (
  overrides: Partial<DraftAppFromImageInput> = {},
): DraftAppFromImageInput => ({
  banner: Buffer.from("fake-banner-bytes"),
  mimeType: "image/png",
  domainId: "domain-1",
  destinationUrl: "https://offer.example.com",
  lang: "en",
  ...overrides,
});

function make(fields: Record<string, unknown>) {
  const ai = {
    extractListing: jest.fn().mockResolvedValue({ fields }),
  } as unknown as AiServiceClient;
  const repo = {
    resolveOrgIdForUser: jest.fn().mockResolvedValue("org-1"),
  } as unknown as PwaManagerRepository;
  return { ai, repo, service: new AiPwaDraftService(ai, repo) };
}

describe("AiPwaDraftService", () => {
  it("викликає vision.extract з base64 банера й tenantId організації", async () => {
    const { ai, service } = make({
      name: "Lucky Spins",
      category: "Casino",
      description: "Win big",
    });
    await service.draftFromImage(baseInput(), user);
    expect(ai.extractListing).toHaveBeenCalledTimes(1);
    const arg = (ai.extractListing as jest.Mock).mock.calls[0][0];
    expect(arg.tenantId).toBe("org-1");
    expect(arg.mimeType).toBe("image/png");
    expect(arg.locale).toBe("en");
    expect(arg.imageBase64).toBe(
      Buffer.from("fake-banner-bytes").toString("base64"),
    );
  });

  it("збирає чернетку з полів vision + вводу користувача; assets off", async () => {
    const { service } = make({
      name: "Lucky Spins Casino",
      author: "QuantiSoft",
      category: "Casino",
      categorySubtitle: "Slots & Live",
      description: "Win big with daily bonuses",
      adsText: "Play now",
      suggestedRating: 4.6,
      reviewsCountLabel: "12K reviews",
      colors: ["#0b1e3f", "#f5c518"],
    });
    const out = await service.draftFromImage(baseInput(), user);
    expect(out.assetsGenerated).toBe(false);
    expect(out.draft).toMatchObject({
      name: "Lucky Spins Casino",
      author: "QuantiSoft",
      category: "Casino",
      categorySubtitle: "Slots & Live",
      description: "Win big with daily bonuses",
      adsText: "Play now",
      rating: "4.6",
      reviewsCountLabel: "12K reviews",
      colors: ["#0b1e3f", "#f5c518"],
      // echoed inputs
      domainId: "domain-1",
      destinationUrl: "https://offer.example.com",
      lang: "en",
    });
  });

  it("assembleDraft затискає rating у [0,5] як рядок і чистить colors", () => {
    const { service } = make({});
    const draft = service.assembleDraft(
      {
        name: "App",
        suggestedRating: 9.9,
        colors: ["#fff", 123, "  "],
        author: 42,
      },
      baseInput({ pushScenarioId: "push-1", cloakConfigId: "cloak-1" }),
      "es",
    );
    expect(draft.rating).toBe("5");
    expect(draft.colors).toEqual(["#fff"]);
    expect(draft.author).toBeUndefined();
    expect(draft.lang).toBe("es");
    expect(draft.pushScenarioId).toBe("push-1");
    expect(draft.cloakConfigId).toBe("cloak-1");
  });

  it("дефолтний lang = en, коли не задано", async () => {
    const { ai, service } = make({ name: "A", category: "C", description: "D" });
    const out = await service.draftFromImage(
      baseInput({ lang: undefined }),
      user,
    );
    expect(out.draft.lang).toBe("en");
    expect((ai.extractListing as jest.Mock).mock.calls[0][0].locale).toBe("en");
  });

  it("відхиляє порожній domainId, порожній банер і не-image mimeType", async () => {
    const { ai, service } = make({ name: "A" });
    await expect(
      service.draftFromImage(baseInput({ domainId: "  " }), user),
    ).rejects.toBeInstanceOf(RpcException);
    await expect(
      service.draftFromImage(baseInput({ banner: Buffer.alloc(0) }), user),
    ).rejects.toBeInstanceOf(RpcException);
    await expect(
      service.draftFromImage(baseInput({ mimeType: "application/pdf" }), user),
    ).rejects.toBeInstanceOf(RpcException);
    expect(ai.extractListing).not.toHaveBeenCalled();
  });
});
