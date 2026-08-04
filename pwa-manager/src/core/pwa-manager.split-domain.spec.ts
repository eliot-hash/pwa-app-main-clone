import { PwaManagerCoreService } from "./pwa-manager.core.service";
import { ScopeType } from "../../../pwa-shared/src/types/org/roles/enums/scope.enum";

// A split holds its domain without any mark on the domain row: it fans out to
// several PWAs, so nothing writes `pwaAppId` and the status stays `active`
// ("free"). Letting a PWA take that domain silently kills the split — the
// router resolves a direct hostname binding before the split fallback, so all
// traffic would land on the one PWA and no error would surface anywhere.
describe("PwaManagerCoreService — domains held by a split", () => {
  const repo = {
    findOne: jest.fn(),
    createApp: jest.fn(),
    update: jest.fn(),
    findDomainById: jest.fn(),
    findActiveSplitForDomain: jest.fn(),
    resolveOrgIdForUser: jest.fn(),
  };
  const saga = { releaseDomain: jest.fn(), startPwaCreationSaga: jest.fn() };
  const routerCache = { invalidateHost: jest.fn() };

  const service = new PwaManagerCoreService(
    repo as any,
    saga as any,
    routerCache as any,
  );

  const user: any = { id: "user-1", scope: ScopeType.CAMPAIGN, orgId: "org-1" };

  const app = {
    id: "pwa-1",
    domainId: "domain-1",
    domains: [{ id: "domain-1", hostname: "a.app" }],
  };

  beforeEach(() => {
    jest.clearAllMocks();
    repo.findOne.mockResolvedValue(app);
    repo.findDomainById.mockResolvedValue({
      id: "domain-2",
      hostname: "b.app",
      pwaAppId: null,
    });
    repo.createApp.mockResolvedValue({ id: "pwa-new" });
    repo.update.mockImplementation((_id: string, data: any) =>
      Promise.resolve({ ...app, ...data }),
    );
    repo.resolveOrgIdForUser.mockResolvedValue("org-1");
    repo.findActiveSplitForDomain.mockResolvedValue(null);
  });

  describe("createApp", () => {
    it("refuses a domain held by a live split", async () => {
      repo.findActiveSplitForDomain.mockResolvedValue({
        id: "split-1",
        isDeleted: false,
      });

      await expect(
        service.createApp({ name: "x", domainId: "domain-2" } as any, user),
      ).rejects.toMatchObject({
        error: { message: expect.stringMatching(/used by a split/) },
      });
      expect(repo.createApp).not.toHaveBeenCalled();
    });

    // PwaSplit.domainId is hard-`@unique` while deletes are soft, so the dead
    // split keeps the row forever — it must not lock the domain away.
    it("allows a domain whose split was soft-deleted", async () => {
      repo.findActiveSplitForDomain.mockResolvedValue(null);

      await service.createApp(
        { name: "x", domainId: "domain-2" } as any,
        user,
      );

      expect(repo.findActiveSplitForDomain).toHaveBeenCalledWith("domain-2");
      expect(repo.createApp).toHaveBeenCalled();
    });

    it("allows a domain with no split at all", async () => {
      await service.createApp({ name: "x", domainId: "domain-2" } as any, user);

      expect(repo.createApp).toHaveBeenCalled();
    });
  });

  describe("updateApp domain swap", () => {
    it("refuses swapping onto a domain held by a live split", async () => {
      repo.findActiveSplitForDomain.mockResolvedValue({
        id: "split-1",
        isDeleted: false,
      });

      await expect(
        service.updateApp("pwa-1", { domainId: "domain-2" } as any, user),
      ).rejects.toMatchObject({
        error: { message: expect.stringMatching(/used by a split/) },
      });
      expect(repo.update).not.toHaveBeenCalled();
      expect(saga.startPwaCreationSaga).not.toHaveBeenCalled();
    });

    it("allows the swap when the domain's split is gone", async () => {
      await service.updateApp("pwa-1", { domainId: "domain-2" } as any, user);

      expect(repo.findActiveSplitForDomain).toHaveBeenCalledWith("domain-2");
      expect(saga.startPwaCreationSaga).toHaveBeenCalled();
    });

    it("does not query splits when the domain is unchanged", async () => {
      await service.updateApp("pwa-1", { name: "renamed" } as any, user);

      expect(repo.findActiveSplitForDomain).not.toHaveBeenCalled();
    });
  });

  describe("cloneApp", () => {
    it("refuses cloning onto a domain held by a live split", async () => {
      repo.findActiveSplitForDomain.mockResolvedValue({
        id: "split-1",
        isDeleted: false,
      });

      await expect(
        service.cloneApp({ id: "pwa-1", domainId: "domain-2" }, user),
      ).rejects.toMatchObject({
        error: { message: expect.stringMatching(/used by a split/) },
      });
      expect(repo.createApp).not.toHaveBeenCalled();
    });
  });
});
