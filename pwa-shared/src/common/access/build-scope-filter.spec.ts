import { RpcException } from "@nestjs/microservices";
import {
  buildScopeFilter,
  resolveScopeContext,
  scopeWhere,
} from "./build-scope-filter";
import { ResourceType } from "../../types/org/roles/enums/resource.enum";
import { ResourceAccessLevel } from "../../types/org/roles/enums/resource-access-level.enum";
import { ScopeType } from "../../types/org/roles/enums/scope.enum";
import { UserPayload } from "../../types/auth/dto/user-payload.dto";

const makeUser = (
  scope: ScopeType,
  level: ResourceAccessLevel,
  overrides: Partial<UserPayload> = {},
): UserPayload => ({
  id: "user-1",
  email: "u@test.com",
  username: "u",
  scope,
  contextId: "ctx-1",
  access: {
    pwaAccess: level,
    pushesAccess: level,
    domainsAccess: level,
    usersAccess: level,
    tokensAccess: level,
    billingAccess: level,
    templatesAccess: level,
  },
  ...overrides,
});

describe("buildScopeFilter", () => {
  describe("PWA resource", () => {
    it("returns no constraint for SYSTEM scope", () => {
      const user = makeUser(ScopeType.SYSTEM, ResourceAccessLevel.Organization);
      expect(buildScopeFilter(user, ResourceType.PWA)).toEqual({});
    });

    it("Own level limits to records the user owns", () => {
      const user = makeUser(ScopeType.TEAM, ResourceAccessLevel.Own);
      expect(buildScopeFilter(user, ResourceType.PWA)).toEqual({
        ownerId: "user-1",
      });
    });

    it("Team level matches the user's team OR records they own", () => {
      const user = makeUser(ScopeType.TEAM, ResourceAccessLevel.Team);
      expect(buildScopeFilter(user, ResourceType.PWA)).toEqual({
        OR: [{ teamId: "ctx-1" }, { ownerId: "user-1" }],
      });
    });

    it("Team level keeps a record owned by the user but in another team (team-transfer)", () => {
      const user = makeUser(ScopeType.TEAM, ResourceAccessLevel.Team);
      const filter = buildScopeFilter(user, ResourceType.PWA) as {
        OR: Record<string, string>[];
      };
      const ownerBranch = filter.OR.find((b) => "ownerId" in b);
      expect(ownerBranch).toEqual({ ownerId: "user-1" });
    });

    it("Organization level limits to the user's campaign", () => {
      const user = makeUser(
        ScopeType.CAMPAIGN,
        ResourceAccessLevel.Organization,
      );
      expect(buildScopeFilter(user, ResourceType.PWA)).toEqual({
        campaignId: "ctx-1",
      });
    });

    it("None level throws PERMISSION_DENIED without producing a filter", () => {
      const user = makeUser(ScopeType.TEAM, ResourceAccessLevel.None);
      expect(() => buildScopeFilter(user, ResourceType.PWA)).toThrow(
        RpcException,
      );
    });

    it("CAMPAIGN scope stays scoped to its campaign even with an unset resource level (implicit Organization)", () => {
      const user = makeUser(ScopeType.CAMPAIGN, ResourceAccessLevel.None, {
        campaignId: "camp-9",
      });
      expect(buildScopeFilter(user, ResourceType.PWA)).toEqual({
        campaignId: "camp-9",
      });
    });
  });

  describe("TOKENS resource (uses tokensAccess)", () => {
    const tokensUser = (level: ResourceAccessLevel): UserPayload => {
      const user = makeUser(ScopeType.TEAM, ResourceAccessLevel.Organization);
      user.access.tokensAccess = level;
      return user;
    };

    it("Own", () => {
      expect(
        buildScopeFilter(
          tokensUser(ResourceAccessLevel.Own),
          ResourceType.TOKENS,
        ),
      ).toEqual({
        ownerId: "user-1",
      });
    });

    it("Team", () => {
      expect(
        buildScopeFilter(
          tokensUser(ResourceAccessLevel.Team),
          ResourceType.TOKENS,
        ),
      ).toEqual({
        OR: [{ teamId: "ctx-1" }, { ownerId: "user-1" }],
      });
    });

    it("Organization", () => {
      expect(
        buildScopeFilter(
          tokensUser(ResourceAccessLevel.Organization),
          ResourceType.TOKENS,
        ),
      ).toEqual({ campaignId: "ctx-1" });
    });

    it("None throws", () => {
      expect(() =>
        buildScopeFilter(
          tokensUser(ResourceAccessLevel.None),
          ResourceType.TOKENS,
        ),
      ).toThrow(RpcException);
    });
  });

  describe("field overrides", () => {
    it("uses a custom owner field (e.g. PwaSession.ownerUserId)", () => {
      const user = makeUser(ScopeType.TEAM, ResourceAccessLevel.Team);
      expect(
        buildScopeFilter(user, ResourceType.PWA, {
          ownerField: "ownerUserId",
        }),
      ).toEqual({
        OR: [{ teamId: "ctx-1" }, { ownerUserId: "user-1" }],
      });
    });
  });
});

describe("resolveScopeContext", () => {
  it("returns the System sentinel for SYSTEM scope, ignoring level", () => {
    const user = makeUser(ScopeType.SYSTEM, ResourceAccessLevel.None);
    expect(resolveScopeContext(user, ResourceType.PUSHES)).toEqual({
      level: "System",
      resource: ResourceType.PUSHES,
    });
  });

  it("carries the resource level plus owner/team/campaign scalars", () => {
    const user = makeUser(ScopeType.TEAM, ResourceAccessLevel.Own, {
      campaignId: "camp-9",
    });
    user.access.pushesAccess = ResourceAccessLevel.Team;
    expect(resolveScopeContext(user, ResourceType.PUSHES)).toEqual({
      level: ResourceAccessLevel.Team,
      ownerId: "user-1",
      teamId: "ctx-1",
      campaignId: "camp-9",
      resource: ResourceType.PUSHES,
    });
  });

  it("falls back to contextId for campaignId when campaignId is absent", () => {
    const user = makeUser(ScopeType.CAMPAIGN, ResourceAccessLevel.Organization);
    expect(resolveScopeContext(user, ResourceType.PWA).campaignId).toBe("ctx-1");
  });
});

describe("scopeWhere", () => {
  it("System → no constraint", () => {
    expect(scopeWhere({ level: "System" })).toEqual({});
  });

  it("Own → ownerId, with custom owner field", () => {
    expect(
      scopeWhere(
        { level: ResourceAccessLevel.Own, ownerId: "u" },
        { ownerField: "createdBy" },
      ),
    ).toEqual({ createdBy: "u" });
  });

  it("Team → team OR owner, with custom owner field", () => {
    expect(
      scopeWhere(
        { level: ResourceAccessLevel.Team, teamId: "t", ownerId: "u" },
        { ownerField: "createdBy" },
      ),
    ).toEqual({ OR: [{ teamId: "t" }, { createdBy: "u" }] });
  });

  it("Organization → campaignId", () => {
    expect(
      scopeWhere({ level: ResourceAccessLevel.Organization, campaignId: "c" }),
    ).toEqual({ campaignId: "c" });
  });

  it("None → throws PERMISSION_DENIED naming the resource", () => {
    expect(() =>
      scopeWhere({
        level: ResourceAccessLevel.None,
        resource: ResourceType.PUSHES,
      }),
    ).toThrow(RpcException);
  });

  it("buildScopeFilter equals scopeWhere ∘ resolveScopeContext", () => {
    const user = makeUser(ScopeType.TEAM, ResourceAccessLevel.Team);
    expect(buildScopeFilter(user, ResourceType.PWA)).toEqual(
      scopeWhere(resolveScopeContext(user, ResourceType.PWA)),
    );
  });
});
