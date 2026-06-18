import { ForbiddenException } from "@nestjs/common";
import { of } from "rxjs";
import { PushAccessGuard } from "./push-access.guard";
import { ResourceType } from "../../../pwa-shared/src/types/org/roles/enums/resource.enum";
import { ResourceAccessLevel } from "../../../pwa-shared/src/types/org/roles/enums/resource-access-level.enum";
import { ScopeType } from "../../../pwa-shared/src/types/org/roles/enums/scope.enum";
import { PushScenarioScopeType } from "../../../pwa-shared/src/types/push/dto/scenario.dto";

type AccessReq = { resource: ResourceType; minLevel: ResourceAccessLevel };

const ownReq: AccessReq = {
  resource: ResourceType.PUSHES,
  minLevel: ResourceAccessLevel.Own,
};

const makeCtx = (
  user: any,
  req: { method: string; params?: Record<string, string>; body?: any },
  requirement?: AccessReq,
) => {
  const reflector = { get: jest.fn().mockReturnValue(requirement) } as any;
  const ctx = {
    getHandler: () => "handler",
    switchToHttp: () => ({
      getRequest: () => ({
        user,
        method: req.method,
        params: req.params ?? {},
        body: req.body ?? {},
      }),
    }),
  } as any;
  return { reflector, ctx };
};

const user = (scope: ScopeType, pushesAccess: ResourceAccessLevel) => ({
  id: "u-1",
  scope,
  access: { pushesAccess },
});

// Builds a guard whose GetScenario returns the given existing scope (or throws).
const makeGuard = (reflector: any, existingScopeType?: string) => {
  const guard = new PushAccessGuard(reflector, {} as any);
  (guard as any).svc = {
    GetScenario: jest
      .fn()
      .mockReturnValue(
        existingScopeType === undefined
          ? of(null)
          : of({ scopeType: existingScopeType }),
      ),
  };
  return guard;
};

describe("PushAccessGuard", () => {
  it("allows endpoints without @RequireAccess (public routes)", async () => {
    const { reflector, ctx } = makeCtx(
      user(ScopeType.TEAM, ResourceAccessLevel.None),
      { method: "POST" },
      undefined,
    );
    await expect(makeGuard(reflector).canActivate(ctx)).resolves.toBe(true);
  });

  it("allows SYSTEM scope unconditionally", async () => {
    const { reflector, ctx } = makeCtx(
      user(ScopeType.SYSTEM, ResourceAccessLevel.None),
      { method: "POST", body: { scopeType: PushScenarioScopeType.GLOBAL } },
      ownReq,
    );
    await expect(makeGuard(reflector).canActivate(ctx)).resolves.toBe(true);
  });

  it("rejects an unauthenticated request", async () => {
    const { reflector, ctx } = makeCtx(undefined, { method: "GET" }, ownReq);
    await expect(makeGuard(reflector).canActivate(ctx)).rejects.toBeInstanceOf(
      ForbiddenException,
    );
  });

  it("allows Own-level read of a scenario", async () => {
    const { reflector, ctx } = makeCtx(
      user(ScopeType.TEAM, ResourceAccessLevel.Own),
      { method: "GET", params: { id: "s-1" } },
      ownReq,
    );
    // Even if the stored scenario is global, reads never escalate.
    await expect(
      makeGuard(reflector, PushScenarioScopeType.GLOBAL).canActivate(ctx),
    ).resolves.toBe(true);
  });

  it("rejects a read below the required level (None < Own)", async () => {
    const { reflector, ctx } = makeCtx(
      user(ScopeType.TEAM, ResourceAccessLevel.None),
      { method: "GET" },
      ownReq,
    );
    await expect(makeGuard(reflector).canActivate(ctx)).rejects.toBeInstanceOf(
      ForbiddenException,
    );
  });

  it("allows Own-level write of a non-global scenario", async () => {
    const { reflector, ctx } = makeCtx(
      user(ScopeType.TEAM, ResourceAccessLevel.Own),
      { method: "POST", body: { scopeType: PushScenarioScopeType.GEO } },
      ownReq,
    );
    await expect(makeGuard(reflector).canActivate(ctx)).resolves.toBe(true);
  });

  it("rejects Own-level write of a global scenario (needs Organization)", async () => {
    const { reflector, ctx } = makeCtx(
      user(ScopeType.TEAM, ResourceAccessLevel.Own),
      { method: "POST", body: { scopeType: PushScenarioScopeType.GLOBAL } },
      ownReq,
    );
    await expect(makeGuard(reflector).canActivate(ctx)).rejects.toBeInstanceOf(
      ForbiddenException,
    );
  });

  it("allows Organization-level write of a global scenario", async () => {
    const { reflector, ctx } = makeCtx(
      user(ScopeType.TEAM, ResourceAccessLevel.Organization),
      { method: "POST", body: { scopeType: PushScenarioScopeType.GLOBAL } },
      ownReq,
    );
    await expect(makeGuard(reflector).canActivate(ctx)).resolves.toBe(true);
  });

  it("allows CAMPAIGN scope to write a global scenario", async () => {
    const { reflector, ctx } = makeCtx(
      user(ScopeType.CAMPAIGN, ResourceAccessLevel.None),
      { method: "POST", body: { scopeType: PushScenarioScopeType.GLOBAL } },
      ownReq,
    );
    await expect(makeGuard(reflector).canActivate(ctx)).resolves.toBe(true);
  });

  it("rejects Own-level edit of an already-global scenario (by :id)", async () => {
    const { reflector, ctx } = makeCtx(
      user(ScopeType.TEAM, ResourceAccessLevel.Own),
      { method: "PUT", params: { id: "s-1" }, body: {} },
      ownReq,
    );
    await expect(
      makeGuard(reflector, PushScenarioScopeType.GLOBAL).canActivate(ctx),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });

  it("allows Organization-level edit of an already-global scenario", async () => {
    const { reflector, ctx } = makeCtx(
      user(ScopeType.TEAM, ResourceAccessLevel.Organization),
      { method: "PUT", params: { id: "s-1" }, body: {} },
      ownReq,
    );
    await expect(
      makeGuard(reflector, PushScenarioScopeType.GLOBAL).canActivate(ctx),
    ).resolves.toBe(true);
  });

  it("allows Own-level delete of a non-global scenario", async () => {
    const { reflector, ctx } = makeCtx(
      user(ScopeType.TEAM, ResourceAccessLevel.Own),
      { method: "DELETE", params: { id: "s-1" } },
      ownReq,
    );
    await expect(
      makeGuard(reflector, PushScenarioScopeType.GEO).canActivate(ctx),
    ).resolves.toBe(true);
  });
});
