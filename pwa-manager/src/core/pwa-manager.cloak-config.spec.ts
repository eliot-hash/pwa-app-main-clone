import { PwaManagerCoreService } from "./pwa-manager.core.service";
import { ScopeType } from "../../../pwa-shared/src/types/org/roles/enums/scope.enum";

// The cloak config is the PWA's geo gate, so binding it is guarded the same way
// on create and on update: it must belong to the actor's own organization.
describe("PwaManagerCoreService — cloak config binding", () => {
  const repo = {
    findOne: jest.fn(),
    update: jest.fn(),
    findDomainById: jest.fn(),
    findCloakConfigById: jest.fn(),
  };
  const saga = { releaseDomain: jest.fn(), startPwaCreationSaga: jest.fn() };
  const routerCache = { invalidateHost: jest.fn() };

  const service = new PwaManagerCoreService(
    repo as any,
    saga as any,
    routerCache as any,
  );

  const user: any = {
    id: "user-1",
    scope: ScopeType.CAMPAIGN,
    orgId: "org-1",
  };

  const app = {
    id: "pwa-1",
    domainId: "domain-1",
    domains: [{ id: "domain-1", hostname: "a.app" }],
  };

  beforeEach(() => {
    jest.clearAllMocks();
    repo.findOne.mockResolvedValue(app);
    repo.update.mockImplementation((_id: string, data: any) =>
      Promise.resolve({ ...app, ...data }),
    );
  });

  it("binds a config owned by the actor's organization", async () => {
    repo.findCloakConfigById.mockResolvedValue({
      id: "cfg-1",
      orgId: "org-1",
    });

    await service.updateApp("pwa-1", { cloakConfigId: "cfg-1" } as any, user);

    expect(repo.update).toHaveBeenCalledWith(
      "pwa-1",
      expect.objectContaining({ cloakConfigId: "cfg-1" }),
    );
  });

  it("refuses a config belonging to another organization", async () => {
    repo.findCloakConfigById.mockResolvedValue({
      id: "cfg-2",
      orgId: "org-999",
    });

    await expect(
      service.updateApp("pwa-1", { cloakConfigId: "cfg-2" } as any, user),
    ).rejects.toThrow(/another organization/);
    expect(repo.update).not.toHaveBeenCalled();
  });

  it("refuses a config that does not exist", async () => {
    repo.findCloakConfigById.mockResolvedValue(null);

    await expect(
      service.updateApp("pwa-1", { cloakConfigId: "ghost" } as any, user),
    ).rejects.toThrow(/not found/);
  });

  // "Enable Cloaking" switched off in the panel sends an empty string.
  it("unbinds on an empty string without looking up a config", async () => {
    await service.updateApp("pwa-1", { cloakConfigId: "" } as any, user);

    expect(repo.findCloakConfigById).not.toHaveBeenCalled();
    expect(repo.update).toHaveBeenCalledWith(
      "pwa-1",
      expect.objectContaining({ cloakConfigId: "" }),
    );
  });

  it("leaves the binding alone when the field is omitted", async () => {
    await service.updateApp("pwa-1", { name: "renamed" } as any, user);

    expect(repo.findCloakConfigById).not.toHaveBeenCalled();
    expect(repo.update.mock.calls[0][1]).not.toHaveProperty("cloakConfigId");
  });
});
