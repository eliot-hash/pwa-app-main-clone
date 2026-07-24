import { RpcException } from "@nestjs/microservices";
import { status } from "@grpc/grpc-js";
import { InviteService } from "./invite.service";
import { InviteRepository } from "./invite.repository";
import { ScopeType } from "../../../pwa-shared/src";
import { RolePriority } from "../../../pwa-shared/src/types/org/roles/enums/role.enums";
import { UserPayload } from "../../../pwa-shared/src/types/auth/dto/user-payload.dto";

const CAMPAIGN_ID = "organization-1";
const TEAM_ID = "team-1";
const ROLE_ID = 42;

const ownerUser = {
  id: "owner-1",
  scope: ScopeType.CAMPAIGN,
  contextId: CAMPAIGN_ID,
} as UserPayload;

const makeInvite = (overrides: Partial<any> = {}) => ({
  id: "invite-1",
  token: "a".repeat(64),
  orgId: CAMPAIGN_ID,
  teamId: TEAM_ID,
  roleId: ROLE_ID,
  maxUses: 1,
  usedCount: 0,
  revoked: false,
  createdById: "owner-1",
  createdAt: new Date("2026-01-01T00:00:00.000Z"),
  updatedAt: new Date("2026-01-01T00:00:00.000Z"),
  role: { id: ROLE_ID, name: "Media Buyer" },
  team: { id: TEAM_ID, name: "Alpha" },
  ...overrides,
});

describe("InviteService", () => {
  let service: InviteService;
  let repo: jest.Mocked<InviteRepository>;

  beforeEach(() => {
    repo = {
      create: jest.fn(),
      findAllByOrganization: jest.fn(),
      findById: jest.fn(),
      findByToken: jest.fn(),
      findTeam: jest.fn(),
      findRole: jest.fn(),
      findTeamUser: jest.fn(),
      getOrganizationRolePriority: jest.fn(),
      revoke: jest.fn(),
      consumeAtomic: jest.fn(),
    } as unknown as jest.Mocked<InviteRepository>;

    service = new InviteService(repo);
  });

  describe("create", () => {
    beforeEach(() => {
      repo.findTeam.mockResolvedValue({
        id: TEAM_ID,
        orgId: CAMPAIGN_ID,
      } as any);
      repo.findRole.mockResolvedValue({
        id: ROLE_ID,
        orgId: CAMPAIGN_ID,
      } as any);
      repo.getOrganizationRolePriority.mockResolvedValue(RolePriority.OWNER);
      repo.create.mockImplementation(
        async (data: any) =>
          makeInvite({ token: data.token, maxUses: data.maxUses }) as any,
      );
    });

    it("creates an invite for a organization owner with a 64-char token", async () => {
      const res = await service.create(
        { roleId: ROLE_ID, teamId: TEAM_ID },
        ownerUser,
      );

      expect(res.token).toHaveLength(64);
      expect(res.usedCount).toBe(0);
      expect(res.revoked).toBe(false);
      expect(res.maxUses).toBe(1);
      expect(res.inviteUrl).toContain(`/register?inviteToken=${res.token}`);
      expect(repo.create).toHaveBeenCalledWith(
        expect.objectContaining({
          orgId: CAMPAIGN_ID,
          teamId: TEAM_ID,
          roleId: ROLE_ID,
          maxUses: 1,
          createdById: ownerUser.id,
        }),
      );
    });

    it("rejects a non-owner with PERMISSION_DENIED", async () => {
      repo.getOrganizationRolePriority.mockResolvedValue(RolePriority.MEMBER);

      await expect(
        service.create({ roleId: ROLE_ID, teamId: TEAM_ID }, ownerUser),
      ).rejects.toMatchObject({ error: { code: status.PERMISSION_DENIED } });
      expect(repo.create).not.toHaveBeenCalled();
    });

    it("rejects a user from another organization", async () => {
      const other = { ...ownerUser, contextId: "organization-2" } as UserPayload;
      await expect(
        service.create({ roleId: ROLE_ID, teamId: TEAM_ID }, other),
      ).rejects.toBeInstanceOf(RpcException);
    });

    it("rejects when the role belongs to another organization", async () => {
      repo.findRole.mockResolvedValue({
        id: ROLE_ID,
        orgId: "organization-2",
      } as any);
      await expect(
        service.create({ roleId: ROLE_ID, teamId: TEAM_ID }, ownerUser),
      ).rejects.toMatchObject({ error: { code: status.NOT_FOUND } });
    });

    it("accepts maxUses at the upper bound (10)", async () => {
      const res = await service.create(
        { roleId: ROLE_ID, teamId: TEAM_ID, maxUses: 10 },
        ownerUser,
      );

      expect(res.maxUses).toBe(10);
      expect(repo.create).toHaveBeenCalledWith(
        expect.objectContaining({ maxUses: 10 }),
      );
    });

    it("rejects maxUses above 10", async () => {
      await expect(
        service.create(
          { roleId: ROLE_ID, teamId: TEAM_ID, maxUses: 11 },
          ownerUser,
        ),
      ).rejects.toMatchObject({ error: { code: status.INVALID_ARGUMENT } });
      expect(repo.create).not.toHaveBeenCalled();
    });
  });

  describe("validate (light-leak guard)", () => {
    it("returns role/team for an active invite", async () => {
      repo.findByToken.mockResolvedValue(makeInvite() as any);
      const res = await service.validate("tok");
      expect(res).toEqual({
        isActive: true,
        role: { id: ROLE_ID, name: "Media Buyer" },
        team: { id: TEAM_ID, name: "Alpha" },
      });
    });

    it("returns {isActive:false} for a revoked invite (no leak)", async () => {
      repo.findByToken.mockResolvedValue(makeInvite({ revoked: true }) as any);
      expect(await service.validate("tok")).toEqual({ isActive: false });
    });

    it("returns {isActive:false} for an exhausted invite (no leak)", async () => {
      repo.findByToken.mockResolvedValue(
        makeInvite({ usedCount: 1, maxUses: 1 }) as any,
      );
      expect(await service.validate("tok")).toEqual({ isActive: false });
    });

    it("returns {isActive:false} for an unknown token (no leak)", async () => {
      repo.findByToken.mockResolvedValue(null as any);
      expect(await service.validate("garbage")).toEqual({ isActive: false });
    });
  });

  describe("consume", () => {
    it("is idempotent: existing membership in THIS invite's team returns without incrementing", async () => {
      repo.findByToken.mockResolvedValue(makeInvite() as any);
      repo.findTeamUser.mockResolvedValue({ teamId: TEAM_ID } as any);

      const res = await service.consume("tok", "user-1");

      expect(res).toEqual({
        teamId: TEAM_ID,
        orgId: CAMPAIGN_ID,
        roleId: ROLE_ID,
      });
      expect(repo.consumeAtomic).not.toHaveBeenCalled();
    });

    it("rejects (generic) when the user already belongs to a DIFFERENT team", async () => {
      repo.findByToken.mockResolvedValue(makeInvite() as any);
      repo.findTeamUser.mockResolvedValue({ teamId: "some-other-team" } as any);

      await expect(service.consume("tok", "user-1")).rejects.toMatchObject({
        error: { code: status.INVALID_ARGUMENT },
      });
      expect(repo.consumeAtomic).not.toHaveBeenCalled();
    });

    it("calls consumeAtomic for a new (teamless) member", async () => {
      repo.findByToken.mockResolvedValue(makeInvite() as any);
      repo.findTeamUser.mockResolvedValue(null as any);
      repo.consumeAtomic.mockResolvedValue({
        teamId: TEAM_ID,
        orgId: CAMPAIGN_ID,
        roleId: ROLE_ID,
      });

      const res = await service.consume("tok", "user-1");

      expect(repo.consumeAtomic).toHaveBeenCalledWith("invite-1", "user-1");
      expect(res.teamId).toBe(TEAM_ID);
    });

    it("throws for an unknown token", async () => {
      repo.findByToken.mockResolvedValue(null as any);
      await expect(service.consume("nope", "user-1")).rejects.toMatchObject({
        error: { code: status.INVALID_ARGUMENT },
      });
    });
  });

  describe("revoke", () => {
    it("revokes an active invite for the owner", async () => {
      repo.findById.mockResolvedValue(makeInvite() as any);
      repo.getOrganizationRolePriority.mockResolvedValue(RolePriority.OWNER);
      repo.revoke.mockResolvedValue(makeInvite({ revoked: true }) as any);

      const res = await service.revoke("invite-1", ownerUser);
      expect(res.revoked).toBe(true);
      expect(repo.revoke).toHaveBeenCalledWith("invite-1", CAMPAIGN_ID);
    });

    it("rejects a non-owner", async () => {
      repo.findById.mockResolvedValue(makeInvite() as any);
      repo.getOrganizationRolePriority.mockResolvedValue(RolePriority.MEMBER);

      await expect(service.revoke("invite-1", ownerUser)).rejects.toMatchObject(
        {
          error: { code: status.PERMISSION_DENIED },
        },
      );
    });
  });
});
