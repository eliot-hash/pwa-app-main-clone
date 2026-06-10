import { CallHandler, ExecutionContext } from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import { RpcException } from "@nestjs/microservices";
import { of } from "rxjs";
import { AccessInterceptor } from "./access.interceptor";
import { AccessRequirement } from "../decorators/access.decorator";
import { ResourceType } from "../../types/org/roles/enums/resource.enum";
import { ResourceAccessLevel } from "../../types/org/roles/enums/resource-access-level.enum";
import { ScopeType } from "../../types/org/roles/enums/scope.enum";
import { UserPayload } from "../../types/auth/dto/user-payload.dto";

const buildUser = (
  scope: ScopeType,
  access: Partial<UserPayload["access"]> = {},
): UserPayload => ({
  id: "user-1",
  email: null,
  username: "tester",
  scope,
  access: {
    pwaAccess: ResourceAccessLevel.None,
    pushesAccess: ResourceAccessLevel.None,
    domainsAccess: ResourceAccessLevel.None,
    usersAccess: ResourceAccessLevel.None,
    statisticsAccess: ResourceAccessLevel.None,
    tokensAccess: ResourceAccessLevel.None,
    billingAccess: ResourceAccessLevel.None,
    ...access,
  },
});

const buildContext = (user?: UserPayload): ExecutionContext =>
  ({
    getHandler: () => () => undefined,
    switchToRpc: () => ({
      getContext: () => ({ user }),
      getData: () => ({}),
    }),
  }) as unknown as ExecutionContext;

const HANDLED = "handled";
const next: CallHandler = { handle: () => of(HANDLED) };

describe("AccessInterceptor", () => {
  let reflector: Reflector;
  let interceptor: AccessInterceptor;

  const mockRequirement = (req?: AccessRequirement) => {
    jest.spyOn(reflector, "get").mockReturnValue(req as never);
  };

  const run = (user?: UserPayload) =>
    new Promise((resolve, reject) => {
      interceptor.intercept(buildContext(user), next).subscribe({
        next: resolve,
        error: reject,
      });
    });

  beforeEach(() => {
    reflector = new Reflector();
    interceptor = new AccessInterceptor(reflector);
  });

  it("passes through when no @RequireAccess metadata is present", async () => {
    mockRequirement(undefined);
    await expect(run(buildUser(ScopeType.TEAM))).resolves.toBe(HANDLED);
  });

  it("throws UNAUTHENTICATED (16) when user is missing", async () => {
    mockRequirement({
      resource: ResourceType.PWA,
      minLevel: ResourceAccessLevel.Own,
    });
    await expect(run(undefined)).rejects.toBeInstanceOf(RpcException);
  });

  it("denies (403) when user level is None", async () => {
    mockRequirement({
      resource: ResourceType.PWA,
      minLevel: ResourceAccessLevel.Own,
    });
    await expect(
      run(buildUser(ScopeType.TEAM, { pwaAccess: ResourceAccessLevel.None })),
    ).rejects.toBeInstanceOf(RpcException);
  });

  it("denies (403) when user level is below the minimum", async () => {
    mockRequirement({
      resource: ResourceType.BILLING,
      minLevel: ResourceAccessLevel.Organization,
    });
    await expect(
      run(
        buildUser(ScopeType.TEAM, { billingAccess: ResourceAccessLevel.Team }),
      ),
    ).rejects.toBeInstanceOf(RpcException);
  });

  it("passes when user level equals the minimum", async () => {
    mockRequirement({
      resource: ResourceType.TOKENS,
      minLevel: ResourceAccessLevel.Team,
    });
    await expect(
      run(buildUser(ScopeType.TEAM, { tokensAccess: ResourceAccessLevel.Team })),
    ).resolves.toBe(HANDLED);
  });

  it("passes when user level exceeds the minimum", async () => {
    mockRequirement({
      resource: ResourceType.STATISTICS,
      minLevel: ResourceAccessLevel.Own,
    });
    await expect(
      run(
        buildUser(ScopeType.TEAM, {
          statisticsAccess: ResourceAccessLevel.Organization,
        }),
      ),
    ).resolves.toBe(HANDLED);
  });

  it("SYSTEM scope passes without checking the level", async () => {
    mockRequirement({
      resource: ResourceType.USERS,
      minLevel: ResourceAccessLevel.Organization,
    });
    // usersAccess None would normally fail, but SYSTEM bypasses
    await expect(
      run(buildUser(ScopeType.SYSTEM, { usersAccess: ResourceAccessLevel.None })),
    ).resolves.toBe(HANDLED);
  });

  it("CAMPAIGN scope passes without checking the level", async () => {
    mockRequirement({
      resource: ResourceType.USERS,
      minLevel: ResourceAccessLevel.Organization,
    });
    await expect(
      run(
        buildUser(ScopeType.CAMPAIGN, { usersAccess: ResourceAccessLevel.None }),
      ),
    ).resolves.toBe(HANDLED);
  });
});
