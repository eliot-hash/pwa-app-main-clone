import { BadRequestException } from "@nestjs/common";
import { CapabilityAdapter } from "../../core/contracts";
import { VisionService } from "./vision.service";
import { makeModuleFixture } from "../testing/module-fixture";

/** Gemini-подібний vision-адаптер: віддає заданий обʼєкт полів + usage. */
function fakeVisionAdapter(
  fields: Record<string, unknown> = {
    name: "Lucky Spins Casino",
    category: "Casino",
    description: "Win big with daily bonuses",
    colors: ["#0b1e3f", "#f5c518"],
    suggestedRating: 4.6,
  },
): CapabilityAdapter<any, any> {
  return {
    key: "gemini/vision",
    capabilityId: "vision.extract",
    model: "gemini-2.5-flash-fake",
    caps: { jsonSchema: true },
    execute: (_req: any, ctx: any) => {
      ctx.reportUsage({ tokensIn: 300, tokensOut: 40, costUsd: 0.0002 });
      return Promise.resolve({
        fields,
        usage: {
          tokensIn: 300,
          tokensOut: 40,
          cachedTokens: 0,
          reasoningTokens: 0,
          units: 1,
          costUsd: 0.0002,
        },
      });
    },
  };
}

describe("VisionService", () => {
  const makeWith = (adapter = fakeVisionAdapter()) => {
    const f = makeModuleFixture([adapter]);
    return { ...f, service: new VisionService(f.inline) };
  };

  const req = (overrides: Record<string, unknown> = {}) => ({
    tenantId: "t1",
    imageBase64: Buffer.from("banner").toString("base64"),
    mimeType: "image/png",
    ...overrides,
  });

  it("повертає нормалізований лістинг з банера", async () => {
    const { service } = makeWith();
    const out = await service.extractListing(req());
    expect(out.fields.name).toBe("Lucky Spins Casino");
    expect(out.fields.category).toBe("Casino");
    expect(out.fields.colors).toEqual(["#0b1e3f", "#f5c518"]);
    expect(out.fields.suggestedRating).toBe(4.6);
  });

  it("синхронний шлях емітить білінг (не обходить облік) з feature vision.listing", async () => {
    const { service, usage } = makeWith();
    await service.extractListing(req());
    expect(usage.records).toHaveLength(1);
    expect(usage.records[0].provider).toBe("gemini");
    expect(usage.records[0].feature).toBe("vision.listing");
    expect(usage.records[0].estimated).toBe(false);
  });

  it("затискає rating у [0,5] і відкидає сміттєві типи", async () => {
    const { service } = makeWith(
      fakeVisionAdapter({
        name: "App",
        category: "Slots",
        description: "d",
        suggestedRating: 9.9,
        colors: ["#fff", 123, ""],
        author: 42, // не рядок — має бути відкинуто
      }),
    );
    const out = await service.extractListing(req());
    expect(out.fields.suggestedRating).toBe(5);
    expect(out.fields.colors).toEqual(["#fff"]);
    expect(out.fields.author).toBeUndefined();
  });

  it("відхиляє порожнє зображення та не-image mimeType ДО виклику провайдера", async () => {
    const { service, usage } = makeWith();
    await expect(
      service.extractListing(req({ imageBase64: "" })),
    ).rejects.toThrow(BadRequestException);
    await expect(
      service.extractListing(req({ mimeType: "application/pdf" })),
    ).rejects.toThrow(BadRequestException);
    expect(usage.records).toHaveLength(0);
  });
});
