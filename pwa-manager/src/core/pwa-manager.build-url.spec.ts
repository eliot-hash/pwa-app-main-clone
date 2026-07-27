import { PwaManagerCoreService } from "./pwa-manager.core.service";

// Focused unit test for the copyable PWA link (buildUrl): it must carry the
// bound pixels' NUMERIC pixel ids as a comma-separated `pixel_ids` param, and
// omit the param entirely when the PWA has no pixels. Runs without a DB — the
// repo is mocked and only findOne (→ mapToResponse) is exercised.
describe("PwaManagerCoreService — buildUrl / pixel_ids", () => {
  const makeApp = (pixels: any[]) => ({
    id: "app-1",
    name: "App",
    domains: [{ id: "dom-1", hostname: "promo.example.com" }],
    domainId: "dom-1",
    contents: [],
    tags: [],
    terms: [],
    pixels,
  });

  const build = (app: any) => {
    const repo = { findOne: jest.fn().mockResolvedValue(app) } as any;
    const service = new PwaManagerCoreService(repo, {} as any, {} as any);
    return service.findOne("app-1");
  };

  it("adds pixel_ids with the numeric pixel ids of every bound pixel", async () => {
    const res = await build(
      makeApp([
        { pixelTokenId: "uuid-a", pixelToken: { pixelId: 735211609874332n } },
        { pixelTokenId: "uuid-b", pixelToken: { pixelId: 981234567890123n } },
      ]),
    );
    expect(res.buildUrl).toBe(
      "https://promo.example.com?pixel_ids=735211609874332,981234567890123&utm_source=facebook&sub1=<your-sub>&offer_id=<your-offer-id>",
    );
  });

  it("omits pixel_ids when the PWA has no pixels", async () => {
    const res = await build(makeApp([]));
    expect(res.buildUrl).toBe(
      "https://promo.example.com?utm_source=facebook&sub1=<your-sub>&offer_id=<your-offer-id>",
    );
  });

  it("skips pixels whose token has no numeric pixelId", async () => {
    const res = await build(
      makeApp([
        { pixelTokenId: "uuid-a", pixelToken: { pixelId: 111n } },
        { pixelTokenId: "uuid-b", pixelToken: { pixelId: null } },
      ]),
    );
    expect(res.buildUrl).toBe(
      "https://promo.example.com?pixel_ids=111&utm_source=facebook&sub1=<your-sub>&offer_id=<your-offer-id>",
    );
  });
});
