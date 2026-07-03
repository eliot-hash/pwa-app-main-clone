import { ForbiddenException } from "@nestjs/common";
import { PushAccessGuard } from "./push-access.guard";
import { ResourceType } from "../../../pwa-shared/src/types/org/roles/enums/resource.enum";
import { ResourceAccessLevel } from "../../../pwa-shared/src/types/org/roles/enums/resource-access-level.enum";
import { ScopeType } from "../../../pwa-shared/src/types/org/roles/enums/scope.enum";

type AccessReq = { resource: ResourceType; minLevel: ResourceAccessLevel };

const ownReq: AccessReq = {
  resource: ResourceType.PUSHES,
  minLevel: ResourceAccessLevel.Own,
};

const orgReq: AccessReq = {
  resource: ResourceType.PUSHES,
  minLevel: ResourceAccessLevel.Organization,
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

const makeGuard = (reflector: any) => new PushAccessGuard(reflector, {} as any);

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
      { method: "POST", body: {} },
      orgReq,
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
    await expect(makeGuard(reflector).canActivate(ctx)).resolves.toBe(true);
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

  it("allows Own-level write of a scenario (no scope escalation anymore)", async () => {
    const { reflector, ctx } = makeCtx(
      user(ScopeType.TEAM, ResourceAccessLevel.Own),
      { method: "POST", body: {} },
      ownReq,
    );
    await expect(makeGuard(reflector).canActivate(ctx)).resolves.toBe(true);
  });

  it("rejects an Own-level user when Organization is required", async () => {
    const { reflector, ctx } = makeCtx(
      user(ScopeType.TEAM, ResourceAccessLevel.Own),
      { method: "POST", body: {} },
      orgReq,
    );
    await expect(makeGuard(reflector).canActivate(ctx)).rejects.toBeInstanceOf(
      ForbiddenException,
    );
  });

  it("allows an Organization-level user when Organization is required", async () => {
    const { reflector, ctx } = makeCtx(
      user(ScopeType.TEAM, ResourceAccessLevel.Organization),
      { method: "POST", body: {} },
      orgReq,
    );
    await expect(makeGuard(reflector).canActivate(ctx)).resolves.toBe(true);
  });

  it("allows CAMPAIGN scope (always holds Organization)", async () => {
    const { reflector, ctx } = makeCtx(
      user(ScopeType.CAMPAIGN, ResourceAccessLevel.None),
      { method: "POST", body: {} },
      orgReq,
    );
    await expect(makeGuard(reflector).canActivate(ctx)).resolves.toBe(true);
  });
});
