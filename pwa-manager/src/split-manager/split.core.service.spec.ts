import { SplitCoreService } from "./split.core.service";

// Putting a PWA into a split (or taking it out) moves which app a hostname
// serves. The router caches its answer per host, so every host whose binding
// moved must be invalidated or it keeps serving the pre-split config.
describe("SplitCoreService — router cache invalidation", () => {
  const repo = {
    findDomain: jest.fn(),
    findApps: jest.fn(),
    findOne: jest.fn(),
    create: jest.fn(),
    update: jest.fn(),
    softDelete: jest.fn(),
  };
  const routerCache = { invalidateHost: jest.fn() };

  const service = new SplitCoreService(repo as any, routerCache as any);

  const split = {
    id: "split-1",
    domainId: "d-split",
    orgId: "org-1",
    domain: { id: "d-split", hostname: "split.app" },
    items: [{ pwaAppId: "pwa-a", weight: 1, pwaApp: { name: "A" } }],
  };

  beforeEach(() => {
    jest.clearAllMocks();
    repo.findDomain.mockResolvedValue({
      id: "d-split",
      pwaAppId: null,
      pwaSplit: null,
    });
    repo.findApps.mockResolvedValue([{ id: "pwa-a", orgId: "org-1" }]);
    repo.findOne.mockResolvedValue(split);
  });

  it("invalidates the split domain and every released member domain on create", async () => {
    repo.create.mockResolvedValue({
      split,
      touchedHosts: ["split.app", "a.app"],
    });

    await service.create({
      domainId: "d-split",
      variants: [{ pwaId: "pwa-a", weight: 1 }],
    } as any);

    expect(routerCache.invalidateHost.mock.calls.flat().sort()).toEqual([
      "a.app",
      "split.app",
    ]);
  });

  it("invalidates each touched host once on update", async () => {
    repo.update.mockResolvedValue({
      split,
      touchedHosts: ["a.app", "b.app", "a.app"],
    });

    await service.update("split-1", {
      variants: [{ pwaId: "pwa-a", weight: 1 }],
    } as any);

    expect(routerCache.invalidateHost.mock.calls.flat().sort()).toEqual([
      "a.app",
      "b.app",
    ]);
  });

  it("invalidates the freed split domain and the restored member domains on delete", async () => {
    repo.softDelete.mockResolvedValue({ touchedHosts: ["split.app", "a.app"] });

    await expect(service.remove("split-1")).resolves.toEqual({ success: true });

    expect(routerCache.invalidateHost.mock.calls.flat().sort()).toEqual([
      "a.app",
      "split.app",
    ]);
  });
});
