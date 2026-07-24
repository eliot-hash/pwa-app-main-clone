import { ForbiddenException } from "@nestjs/common";
import { RpcException } from "@nestjs/microservices";
import { status } from "@grpc/grpc-js";
import { RoleService } from "./role.service";
import { RoleRepository } from "./role.repository";
import {
  AccessProfileDto,
  ResourceAccessLevel,
  ScopeType,
} from "../../../pwa-shared/src";
import { SystemRoleName } from "../../../pwa-shared/src/types/org/roles/enums/role.enums";
import { UserPayload } from "../../../pwa-shared/src/types/auth/dto/user-payload.dto";

const SYSTEM_USER: UserPayload = {
  id: "sys-user",
  email: null,
  username: "root",
  scope: ScopeType.SYSTEM,
  access: {
    pwaAccess: ResourceAccessLevel.Organization,
    pushesAccess: ResourceAccessLevel.Organization,
    domainsAccess: ResourceAccessLevel.Organization,
    usersAccess: ResourceAccessLevel.Organization,
    tokensAccess: ResourceAccessLevel.Organization,
    billingAccess: ResourceAccessLevel.Organization,
    templatesAccess: ResourceAccessLevel.Organization,
  },
};

const validProfile = (
  overrides: Partial<AccessProfileDto> = {},
): AccessProfileDto => ({
  pwaAccess: ResourceAccessLevel.Own,
  pushesAccess: ResourceAccessLevel.Own,
  domainsAccess: ResourceAccessLevel.Own,
  usersAccess: ResourceAccessLevel.Team,
  tokensAccess: ResourceAccessLevel.Own,
  billingAccess: ResourceAccessLevel.Team,
  templatesAccess: ResourceAccessLevel.Team,
  ...overrides,
});

const buildRole = (overrides: Partial<any> = {}): any => ({
  id: 5,
  name: "Custom",
  description: "",
  scope: ScopeType.TEAM,
  orgId: null,
  teamId: "team-1",
  isProtected: false,
  accessProfileId: "profile-1",
  priority: 50,
  team: null,
  accessProfile: {
    id: "profile-1",
    pwaAccess: ResourceAccessLevel.Own,
    pushesAccess: ResourceAccessLevel.None,
    domainsAccess: ResourceAccessLevel.Own,
    usersAccess: ResourceAccessLevel.None,
    tokensAccess: ResourceAccessLevel.Own,
    billingAccess: ResourceAccessLevel.Team,
    templatesAccess: ResourceAccessLevel.Team,
  },
  ...overrides,
});

const expectRpcCode = async (promise: Promise<unknown>, code: status) => {
  await expect(promise).rejects.toBeInstanceOf(RpcException);
  await promise.catch((err: RpcException) => {
    expect((err.getError() as { code: status }).code).toBe(code);
  });
};

describe("RoleService", () => {
  let repo: jest.Mocked<RoleRepository>;
  let service: RoleService;

  beforeEach(() => {
    repo = {
      findById: jest.fn(),
      findByNameAndContext: jest.fn().mockResolvedValue(null),
      create: jest.fn(),
      update: jest.fn(),
      upsertAccessProfile: jest.fn(),
      countActiveUsers: jest.fn(),
      delete: jest.fn(),
      isOrganizationOwner: jest.fn(),
      findUserOrganizationId: jest.fn(),
      findUserTeamId: jest.fn(),
      findTeamOrganizationId: jest.fn(),
      assignUserToContext: jest.fn(),
    } as unknown as jest.Mocked<RoleRepository>;

    service = new RoleService(repo);
  });

  describe("validateAccessProfile (via create)", () => {
    const createWith = (profile: AccessProfileDto) =>
      service.create(
        { name: "R", access: profile },
        ScopeType.SYSTEM,
      );

    it("rejects usersAccess = Own", async () => {
      await expectRpcCode(
        createWith(validProfile({ usersAccess: ResourceAccessLevel.Own })),
        status.INVALID_ARGUMENT,
      );
    });

    it("rejects pwaAccess = None", async () => {
      await expectRpcCode(
        createWith(validProfile({ pwaAccess: ResourceAccessLevel.None })),
        status.INVALID_ARGUMENT,
      );
    });

    it("rejects domainsAccess = None", async () => {
      await expectRpcCode(
        createWith(validProfile({ domainsAccess: ResourceAccessLevel.None })),
        status.INVALID_ARGUMENT,
      );
    });

    it("accepts billingAccess = None", async () => {
      repo.create.mockResolvedValue(buildRole());
      await expect(
        createWith(validProfile({ billingAccess: ResourceAccessLevel.None })),
      ).resolves.toBeDefined();
    });

    it("rejects billingAccess = Own", async () => {
      await expectRpcCode(
        createWith(validProfile({ billingAccess: ResourceAccessLevel.Own })),
        status.INVALID_ARGUMENT,
      );
    });

    it("accepts a valid profile and maps all 7 fields", async () => {
      repo.create.mockResolvedValue(buildRole());
      const profile = validProfile();
      await service.create({ name: "R", access: profile }, ScopeType.SYSTEM);

      expect(repo.create).toHaveBeenCalledTimes(1);
      const profileData = repo.create.mock.calls[0][1];
      expect(profileData).toEqual({
        pwaAccess: profile.pwaAccess,
        pushesAccess: profile.pushesAccess,
        domainsAccess: profile.domainsAccess,
        usersAccess: profile.usersAccess,
        tokensAccess: profile.tokensAccess,
        billingAccess: profile.billingAccess,
        templatesAccess: profile.templatesAccess,
      });
    });
  });

  describe("create", () => {
    it("passes empty profile data (model defaults) when accessProfile omitted", async () => {
      repo.create.mockResolvedValue(buildRole());
      await service.create({ name: "R" }, ScopeType.SYSTEM);
      expect(repo.create.mock.calls[0][1]).toEqual({});
    });

    it("rejects isProtected:true from a regular client", async () => {
      await expectRpcCode(
        service.create({ name: "R", isProtected: true }, ScopeType.SYSTEM),
        status.INVALID_ARGUMENT,
      );
      expect(repo.create).not.toHaveBeenCalled();
    });

    it("allows isProtected:true for system seeding (allowProtected)", async () => {
      repo.create.mockResolvedValue(buildRole({ isProtected: true }));
      await service.create(
        { name: "R", isProtected: true },
        ScopeType.SYSTEM,
        undefined,
        undefined,
        undefined,
        true,
      );
      expect(repo.create.mock.calls[0][0]).toMatchObject({ isProtected: true });
    });
  });

  describe("update", () => {
    it("returns FAILED_PRECONDITION for a protected role", async () => {
      repo.findById.mockResolvedValue(buildRole({ isProtected: true }));
      await expectRpcCode(
        service.update({ id: "5", name: "x" }, SYSTEM_USER),
        status.FAILED_PRECONDITION,
      );
      expect(repo.update).not.toHaveBeenCalled();
    });

    it("rejects isProtected:true from a regular client", async () => {
      repo.findById.mockResolvedValue(buildRole());
      await expectRpcCode(
        service.update({ id: "5", isProtected: true }, SYSTEM_USER),
        status.INVALID_ARGUMENT,
      );
    });

    it("validates accessProfile before writing", async () => {
      repo.findById.mockResolvedValue(buildRole());
      await expectRpcCode(
        service.update(
          {
            id: "5",
            access: validProfile({ billingAccess: ResourceAccessLevel.Own }),
          },
          SYSTEM_USER,
        ),
        status.INVALID_ARGUMENT,
      );
      expect(repo.update).not.toHaveBeenCalled();
    });
  });

  describe("delete", () => {
    it("returns FAILED_PRECONDITION for a protected role", async () => {
      repo.findById.mockResolvedValue(buildRole({ isProtected: true }));
      await expectRpcCode(
        service.delete("5", SYSTEM_USER),
        status.FAILED_PRECONDITION,
      );
      expect(repo.delete).not.toHaveBeenCalled();
    });

    it("returns FAILED_PRECONDITION with the active-user count", async () => {
      repo.findById.mockResolvedValue(buildRole());
      repo.countActiveUsers.mockResolvedValue(3);
      const promise = service.delete("5", SYSTEM_USER);
      await expect(promise).rejects.toBeInstanceOf(RpcException);
      await promise.catch((err: RpcException) => {
        const error = err.getError() as { code: status; message: string };
        expect(error.code).toBe(status.FAILED_PRECONDITION);
        expect(error.message).toContain("3 active users");
      });
      expect(repo.delete).not.toHaveBeenCalled();
    });

    it("deletes a role with no active users", async () => {
      repo.findById.mockResolvedValue(buildRole());
      repo.countActiveUsers.mockResolvedValue(0);
      await service.delete("5", SYSTEM_USER);
      expect(repo.delete).toHaveBeenCalledWith(5);
    });

    it("deletes a role whose name matches a legacy SystemRoleName but isProtected=false", async () => {
      repo.findById.mockResolvedValue(
        buildRole({ name: SystemRoleName.MEDIA_BUYER, isProtected: false }),
      );
      repo.countActiveUsers.mockResolvedValue(0);
      await service.delete("5", SYSTEM_USER);
      expect(repo.delete).toHaveBeenCalledWith(5);
    });
  });

  describe("getAccessProfile", () => {
    it("returns the 7-field profile for a normal role", async () => {
      const role = buildRole();
      repo.findById.mockResolvedValue(role);
      const result = await service.getAccessProfile("5");
      expect(result).toEqual({
        roleId: "5",
        access: {
          pwaAccess: role.accessProfile.pwaAccess,
          pushesAccess: role.accessProfile.pushesAccess,
          domainsAccess: role.accessProfile.domainsAccess,
          usersAccess: role.accessProfile.usersAccess,
          tokensAccess: role.accessProfile.tokensAccess,
          billingAccess: role.accessProfile.billingAccess,
          templatesAccess: role.accessProfile.templatesAccess,
        },
      });
    });

    it("returns FAILED_PRECONDITION for a protected role", async () => {
      repo.findById.mockResolvedValue(buildRole({ isProtected: true }));
      await expectRpcCode(
        service.getAccessProfile("5"),
        status.FAILED_PRECONDITION,
      );
    });
  });

  describe("updateAccessProfile", () => {
    it("updates the profile IN PLACE without changing accessProfileId", async () => {
      const role = buildRole();
      repo.findById.mockResolvedValue(role);
      repo.upsertAccessProfile.mockResolvedValue(buildRole());

      await service.updateAccessProfile("5", validProfile());

      expect(repo.upsertAccessProfile).toHaveBeenCalledTimes(1);
      const [roleId, profileId] = repo.upsertAccessProfile.mock.calls[0];
      expect(roleId).toBe(5);
      expect(profileId).toBe("profile-1"); // existing id reused → no new row
    });

    it("rejects an invalid profile and writes nothing", async () => {
      repo.findById.mockResolvedValue(buildRole());
      await expectRpcCode(
        service.updateAccessProfile(
          "5",
          validProfile({ usersAccess: ResourceAccessLevel.Own }),
        ),
        status.INVALID_ARGUMENT,
      );
      expect(repo.upsertAccessProfile).not.toHaveBeenCalled();
    });

    it("returns FAILED_PRECONDITION for a protected role", async () => {
      repo.findById.mockResolvedValue(buildRole({ isProtected: true }));
      await expectRpcCode(
        service.updateAccessProfile("5", validProfile()),
        status.FAILED_PRECONDITION,
      );
      expect(repo.upsertAccessProfile).not.toHaveBeenCalled();
    });
  });

  describe("assignRoleToUser", () => {
    const CAMPAIGN_ID = "organization-1";
    const TEAM_ID = "team-1";

    const campaignActor: UserPayload = {
      id: "actor-1",
      email: null,
      username: "actor",
      scope: ScopeType.CAMPAIGN,
      contextId: CAMPAIGN_ID,
    } as UserPayload;

    const teamActor: UserPayload = {
      id: "actor-1",
      email: null,
      username: "actor",
      scope: ScopeType.TEAM,
      contextId: TEAM_ID,
    } as UserPayload;

    it("assigns a CAMPAIGN role to a brand-new (unaffiliated) user", async () => {
      repo.findById.mockResolvedValue(
        buildRole({
          scope: ScopeType.CAMPAIGN,
          orgId: CAMPAIGN_ID,
          teamId: null,
          priority: 50,
        }),
      );
      repo.findUserOrganizationId.mockResolvedValue(null);

      await service.assignRoleToUser(
        { userId: "new-user", roleId: 5 },
        campaignActor,
      );

      expect(repo.assignUserToContext).toHaveBeenCalledWith(
        "new-user",
        5,
        ScopeType.CAMPAIGN,
        CAMPAIGN_ID,
      );
    });

    it("rejects a CAMPAIGN role assignment when the target belongs to a different organization (cross-tenant hijack)", async () => {
      repo.findById.mockResolvedValue(
        buildRole({
          scope: ScopeType.CAMPAIGN,
          orgId: CAMPAIGN_ID,
          teamId: null,
          priority: 50,
        }),
      );
      repo.findUserOrganizationId.mockResolvedValue("other-organization");

      await expect(
        service.assignRoleToUser(
          { userId: "stranger", roleId: 5 },
          campaignActor,
        ),
      ).rejects.toBeInstanceOf(ForbiddenException);

      expect(repo.assignUserToContext).not.toHaveBeenCalled();
    });

    it("assigns a TEAM role to a brand-new (unaffiliated) user", async () => {
      repo.findById.mockResolvedValue(
        buildRole({
          scope: ScopeType.TEAM,
          orgId: null,
          teamId: TEAM_ID,
          priority: 50,
        }),
      );
      repo.findUserTeamId.mockResolvedValue(null);
      repo.findUserOrganizationId.mockResolvedValue(null);

      await service.assignRoleToUser(
        { userId: "new-user", roleId: 5 },
        teamActor,
      );

      expect(repo.assignUserToContext).toHaveBeenCalledWith(
        "new-user",
        5,
        ScopeType.TEAM,
        TEAM_ID,
      );
    });

    it("rejects a TEAM role assignment when the target belongs to a different team", async () => {
      repo.findById.mockResolvedValue(
        buildRole({
          scope: ScopeType.TEAM,
          orgId: null,
          teamId: TEAM_ID,
          priority: 50,
        }),
      );
      repo.findUserTeamId.mockResolvedValue("other-team");

      await expect(
        service.assignRoleToUser(
          { userId: "stranger", roleId: 5 },
          teamActor,
        ),
      ).rejects.toBeInstanceOf(ForbiddenException);

      expect(repo.assignUserToContext).not.toHaveBeenCalled();
    });

    it("rejects a TEAM role assignment for a teamless member of a DIFFERENT organization", async () => {
      repo.findById.mockResolvedValue(
        buildRole({
          scope: ScopeType.TEAM,
          orgId: null,
          teamId: TEAM_ID,
          priority: 50,
        }),
      );
      repo.findUserTeamId.mockResolvedValue(null);
      repo.findUserOrganizationId.mockResolvedValue("other-organization");
      repo.findTeamOrganizationId.mockResolvedValue(CAMPAIGN_ID);

      await expect(
        service.assignRoleToUser(
          { userId: "stranger", roleId: 5 },
          teamActor,
        ),
      ).rejects.toBeInstanceOf(ForbiddenException);

      expect(repo.assignUserToContext).not.toHaveBeenCalled();
    });

    it("allows a TEAM role assignment for a teamless member of the SAME organization", async () => {
      repo.findById.mockResolvedValue(
        buildRole({
          scope: ScopeType.TEAM,
          orgId: null,
          teamId: TEAM_ID,
          priority: 50,
        }),
      );
      repo.findUserTeamId.mockResolvedValue(null);
      repo.findUserOrganizationId.mockResolvedValue(CAMPAIGN_ID);
      repo.findTeamOrganizationId.mockResolvedValue(CAMPAIGN_ID);

      await service.assignRoleToUser(
        { userId: "teamless-member", roleId: 5 },
        teamActor,
      );

      expect(repo.assignUserToContext).toHaveBeenCalledWith(
        "teamless-member",
        5,
        ScopeType.TEAM,
        TEAM_ID,
      );
    });
  });
});
