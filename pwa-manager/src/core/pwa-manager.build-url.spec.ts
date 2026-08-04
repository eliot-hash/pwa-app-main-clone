import { PwaManagerCoreService } from "./pwa-manager.core.service";

// Focused unit test for the copyable PWA link (buildUrl): pixels are resolved
// server-side from the domain's PWA bindings, so the link must stay clean —
// NO pixel_ids param regardless of how many pixels are bound. Runs without a
// DB — the repo is mocked and only findOne (→ mapToResponse) is exercised.
describe("PwaManagerCoreService — buildUrl", () => {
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

  const CLEAN_URL =
    "https://promo.example.com?utm_source=facebook&sub1=<your-sub>&offer_id=<your-offer-id>";

  it("does not carry pixel_ids even when pixels are bound", async () => {
    const res = await build(
      makeApp([
        { pixelTokenId: "uuid-a", pixelToken: { pixelId: 735211609874332n } },
        { pixelTokenId: "uuid-b", pixelToken: { pixelId: 981234567890123n } },
      ]),
    );
    expect(res.buildUrl).toBe(CLEAN_URL);
  });

  it("builds the same clean link when the PWA has no pixels", async () => {
    const res = await build(makeApp([]));
    expect(res.buildUrl).toBe(CLEAN_URL);
  });

  it("still exposes the bound pixels in the response for the panel", async () => {
    const res = await build(
      makeApp([
        { pixelTokenId: "uuid-a", pixelToken: { pixelId: 111n } },
        { pixelTokenId: "uuid-b", pixelToken: { pixelId: null } },
      ]),
    );
    expect(res.pixelIds).toEqual(["uuid-a", "uuid-b"]);
    expect(res.pixels.map((p: any) => p.pixelId)).toEqual(["111", null]);
  });
});
