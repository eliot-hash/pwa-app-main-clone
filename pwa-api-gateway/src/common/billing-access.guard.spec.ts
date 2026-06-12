import { ForbiddenException } from "@nestjs/common";
import { BillingAccessGuard } from "./billing-access.guard";
import { ResourceType } from "../../../pwa-shared/src/types/org/roles/enums/resource.enum";
import { ResourceAccessLevel } from "../../../pwa-shared/src/types/org/roles/enums/resource-access-level.enum";
import { ScopeType } from "../../../pwa-shared/src/types/org/roles/enums/scope.enum";

type AccessReq = { resource: ResourceType; minLevel: ResourceAccessLevel };

const makeCtx = (user: any, params: Record<string, string>, requirement?: AccessReq) => {
  const reflector = { get: jest.fn().mockReturnValue(requirement) } as any;
  const ctx = {
    getHandler: () => "handler",
    switchToHttp: () => ({
      getRequest: () => ({
        user,
        params,
        headers: { authorization: "Bearer token" },
      }),
    }),
  } as any;
  return { reflector, ctx };
};

const user = (
  scope: ScopeType,
  billingAccess: ResourceAccessLevel,
  contextId: string,
) => ({
  id: "u-1",
  scope,
  contextId,
  access: { billingAccess },
});

describe("BillingAccessGuard", () => {
  const teamReq: AccessReq = {
    resource: ResourceType.BILLING,
    minLevel: ResourceAccessLevel.Team,
  };
  const orgReq: AccessReq = {
    resource: ResourceType.BILLING,
    minLevel: ResourceAccessLevel.Organization,
  };

  it("allows endpoints without @RequireAccess (manual adjustments)", async () => {
    const { reflector, ctx } = makeCtx(
      user(ScopeType.TEAM, ResourceAccessLevel.None, "team-1"),
      { teamId: "team-1" },
      undefined,
    );
    const guard = new BillingAccessGuard(reflector, {} as any);
    await expect(guard.canActivate(ctx)).resolves.toBe(true);
  });

  it("allows SYSTEM scope unconditionally", async () => {
    const { reflector, ctx } = makeCtx(
      user(ScopeType.SYSTEM, ResourceAccessLevel.None, "sys"),
      { teamId: "team-9" },
      teamReq,
    );
    const guard = new BillingAccessGuard(reflector, {} as any);
    await expect(guard.canActivate(ctx)).resolves.toBe(true);
  });

  it("allows a Team user on their own team", async () => {
    const { reflector, ctx } = makeCtx(
      user(ScopeType.TEAM, ResourceAccessLevel.Team, "team-1"),
      { teamId: "team-1" },
      teamReq,
    );
    const guard = new BillingAccessGuard(reflector, {} as any);
    await expect(guard.canActivate(ctx)).resolves.toBe(true);
  });

  it("rejects a Team user on another team", async () => {
    const { reflector, ctx } = makeCtx(
      user(ScopeType.TEAM, ResourceAccessLevel.Team, "team-1"),
      { teamId: "team-2" },
      teamReq,
    );
    const guard = new BillingAccessGuard(reflector, {} as any);
    await expect(guard.canActivate(ctx)).rejects.toBeInstanceOf(
      ForbiddenException,
    );
  });

  it("rejects a Team-level user on a campaign endpoint (level gate)", async () => {
    const { reflector, ctx } = makeCtx(
      user(ScopeType.TEAM, ResourceAccessLevel.Team, "team-1"),
      { campaignId: "camp-1" },
      orgReq,
    );
    const guard = new BillingAccessGuard(reflector, {} as any);
    await expect(guard.canActivate(ctx)).rejects.toBeInstanceOf(
      ForbiddenException,
    );
  });

  it("allows a CAMPAIGN user on their own campaign", async () => {
    const { reflector, ctx } = makeCtx(
      user(ScopeType.CAMPAIGN, ResourceAccessLevel.Organization, "camp-1"),
      { campaignId: "camp-1" },
      orgReq,
    );
    const guard = new BillingAccessGuard(reflector, {} as any);
    await expect(guard.canActivate(ctx)).resolves.toBe(true);
  });

  it("rejects a CAMPAIGN user on another campaign", async () => {
    const { reflector, ctx } = makeCtx(
      user(ScopeType.CAMPAIGN, ResourceAccessLevel.Organization, "camp-1"),
      { campaignId: "camp-2" },
      orgReq,
    );
    const guard = new BillingAccessGuard(reflector, {} as any);
    await expect(guard.canActivate(ctx)).rejects.toBeInstanceOf(
      ForbiddenException,
    );
  });

  it("allows an Organization user on a team within their organization", async () => {
    const { reflector, ctx } = makeCtx(
      user(ScopeType.CAMPAIGN, ResourceAccessLevel.Organization, "camp-1"),
      { teamId: "team-7" },
      teamReq,
    );
    const teamClient = {
      findOne: jest.fn().mockResolvedValue({ id: "team-7", campaignId: "camp-1" }),
    } as any;
    const guard = new BillingAccessGuard(reflector, teamClient);
    await expect(guard.canActivate(ctx)).resolves.toBe(true);
  });

  it("rejects an Organization user on a team from another organization", async () => {
    const { reflector, ctx } = makeCtx(
      user(ScopeType.CAMPAIGN, ResourceAccessLevel.Organization, "camp-1"),
      { teamId: "team-7" },
      teamReq,
    );
    const teamClient = {
      findOne: jest.fn().mockResolvedValue({ id: "team-7", campaignId: "camp-2" }),
    } as any;
    const guard = new BillingAccessGuard(reflector, teamClient);
    await expect(guard.canActivate(ctx)).rejects.toBeInstanceOf(
      ForbiddenException,
    );
  });
});
