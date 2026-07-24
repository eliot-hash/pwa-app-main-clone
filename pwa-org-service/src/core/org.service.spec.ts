import { Test, TestingModule } from "@nestjs/testing";
import { PrismaService } from "../../../pwa-prisma/src";
import { OrganizationService } from "../organization/organization.service";
import { RoleService } from "../roles/role.service";
import { TeamService } from "../team/team.service";
import { MemberService } from "../member/member.service";
import { ResourceAccessLevel, ScopeType } from "../../../pwa-shared/src";
import { UserPayload } from "../../../pwa-shared/src/types/auth/dto/user-payload.dto";
import { SystemRoleName } from "../../../pwa-shared/src/types/org/roles/enums/role.enums";
import { OrganizationRepository } from "../organization/organization.repository";
import { RoleRepository } from "../roles/role.repository";
import { TeamRepository } from "../team/team.repository";
import { MemberRepository } from "../member/member.repository";
import { RefreshStore } from "../../../pwa-shared/src/modules/auth/common/refresh.store";

import { join } from "path";
import { ClientsModule, Transport } from "@nestjs/microservices";

describe("Org System Integration Test (Organization, Role, Team, Member)", () => {
  jest.setTimeout(30000);

  let prisma: PrismaService;
  let campaignService: OrganizationService;
  let roleService: RoleService;
  let teamService: TeamService;
  let memberService: MemberService;

  const ownerEmail = "owner_e2e@test.com";
  const memberEmail = "member_e2e@test.com";
  let ownerId: string;
  let memberId: string;

  let orgId: string;
  let customRoleId: string;
  let teamId: string;

  beforeAll(async () => {
    const AUTH_PROTO_DIR = join(process.cwd(), "../pwa-protos/protos");
    const module: TestingModule = await Test.createTestingModule({
      imports: [
        ClientsModule.register([
          {
            name: "AUTH_PACKAGE",
            transport: Transport.GRPC,
            options: {
              package: "auth.v1",
              protoPath: join(AUTH_PROTO_DIR, "auth.proto"),
              url: process.env.AUTH_SERVICE_GRPC_URL || "localhost:50051",
              loader: {
                includeDirs: [AUTH_PROTO_DIR],
                keepCase: false,
                longs: String,
                enums: String,
                defaults: true,
                oneofs: true,
              },
            },
          },
        ]),
      ],
      providers: [
        PrismaService,
        OrganizationService,
        RoleService,
        TeamService,
        MemberService,
        OrganizationRepository,
        RoleRepository,
        TeamRepository,
        MemberRepository,
        RefreshStore,
      ],
    }).compile();

    await module.init();

    prisma = module.get(PrismaService);
    campaignService = module.get(OrganizationService);
    roleService = module.get(RoleService);
    teamService = module.get(TeamService);
    memberService = module.get(MemberService);

    await prisma.teamUser.deleteMany();
    await prisma.team.deleteMany();
    await prisma.organizationUser.deleteMany();
    await prisma.role.deleteMany({
      where: {
        name: { not: SystemRoleName.PRODUCT_OWNER },
      },
    });
    await prisma.pwaDetails.deleteMany();
    await prisma.pwaVersion.deleteMany();
    await prisma.cloak.deleteMany();
    await prisma.pwaContent.deleteMany();
    await prisma.pwaEventsConfig.deleteMany();
    await prisma.pwaSession.deleteMany();
    await prisma.eventLog.deleteMany();
    await prisma.pwaApp.deleteMany();
    await prisma.organization.deleteMany();
    await prisma.userProfile.deleteMany({
      where: {
        email: {
          in: [
            ownerEmail,
            memberEmail,
            "new_lead@test.com",
            "leadcre@test.com",
            "leadupd@test.com",
            "guard_lead@test.com",
            "team_only_lead@test.com",
            "both_scope_lead@test.com",
            "auto_lead@test.com",
            "regular_member@test.com",
            "wo_lead@test.com",
            "wo_new_lead@test.com",
            "del_lead_guard@test.com",
          ],
        },
      },
    });

    const owner = await prisma.userProfile.create({
      data: {
        username: "owner_e2e",
        email: ownerEmail,
        scope: ScopeType.SYSTEM,
        passwordHash: "hash",
      },
    });
    ownerId = owner.id;

    const member = await prisma.userProfile.create({
      data: {
        username: "member_e2e",
        email: memberEmail,
        scope: ScopeType.SYSTEM,
        passwordHash: "hash",
      },
    });
    memberId = member.id;

    await roleService.onModuleInit();
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  describe("Organization Service", () => {
    it("should create a new Organization", async () => {
      const result = await campaignService.create(
        {
          name: "E2E Test Organization",
          ownerId,
        },
        ownerId,
      );

      expect(result).toBeDefined();
      expect(result.id).toBeDefined();
      expect(result.name).toBe("E2E Test Organization");

      orgId = result.id;
    });
  });

  describe("Role Service", () => {
    it("should create a custom Role in Organization", async () => {
      const roleResponse = await roleService.create(
        {
          name: "Marketing Manager",
          description: "Can manage ads",
          access: {
            pwaAccess: ResourceAccessLevel.Own,
            pushesAccess: ResourceAccessLevel.Own,
            domainsAccess: ResourceAccessLevel.Own,
            usersAccess: ResourceAccessLevel.Team,
            tokensAccess: ResourceAccessLevel.Own,
            billingAccess: ResourceAccessLevel.Team,
            templatesAccess: ResourceAccessLevel.Team,
          },
        },
        ScopeType.CAMPAIGN,
        orgId,
      );

      expect(roleResponse).toBeDefined();
      expect(roleResponse.scope).toBe(ScopeType.CAMPAIGN);
      customRoleId = roleResponse.id;
      expect(roleResponse.access.billingAccess).toBe(ResourceAccessLevel.Team);
    });
  });

  describe("Member Flow (Organization)", () => {
    it("should add an EXISTING user to the organization (membership fixture)", async () => {
      // Members now join via invite consume; here we seed the membership directly
      // so the downstream role/scope assertions have something to act on.
      const result = await prisma.organizationUser.create({
        data: {
          userProfileId: memberId,
          orgId,
          roleId: parseInt(customRoleId),
        },
      });

      expect(result).toBeDefined();
      expect(result.userProfileId).toBe(memberId);
      expect(result.orgId).toBe(orgId);
      expect(result.roleId).toBe(parseInt(customRoleId));
    });

    it("should update member role via RoleService", async () => {
      const viewerRole = await roleService.create(
        {
          name: "Organization Viewer",
          description: "Read only",
          access: {
            pwaAccess: ResourceAccessLevel.Own,
            pushesAccess: ResourceAccessLevel.Own,
            domainsAccess: ResourceAccessLevel.Own,
            usersAccess: ResourceAccessLevel.Team,
            tokensAccess: ResourceAccessLevel.Own,
            billingAccess: ResourceAccessLevel.Team,
            templatesAccess: ResourceAccessLevel.Team,
          },
        },
        ScopeType.CAMPAIGN,
        orgId,
      );

      await roleService.assignRoleToUser(
        {
          userId: memberId,
          roleId: parseInt(viewerRole.id),
        },
        { scope: ScopeType.CAMPAIGN, contextId: orgId } as UserPayload,
      );

      const updatedMember = await prisma.organizationUser.findFirst({
        where: { userProfileId: memberId, orgId: orgId },
        include: { role: true },
      });

      expect(updatedMember?.role.name).toBe("Organization Viewer");
    });
  });

  describe("Team Service", () => {
    it("should create a Team", async () => {
      const team = await teamService.create(
        {
          name: "Alpha Squad",
          orgId: orgId,
        },
        { scope: ScopeType.SYSTEM } as UserPayload,
      );

      expect(team).toBeDefined();
      expect(team.orgId).toBe(orgId);
      teamId = team.id;
    });

    it("should create a Team Role", async () => {
      const teamRole = await roleService.create(
        {
          name: "Team Lead",
          description: "Squad leader",
          access: {
            pwaAccess: ResourceAccessLevel.Own,
            pushesAccess: ResourceAccessLevel.Own,
            domainsAccess: ResourceAccessLevel.Own,
            usersAccess: ResourceAccessLevel.Team,
            tokensAccess: ResourceAccessLevel.Own,
            billingAccess: ResourceAccessLevel.Team,
            templatesAccess: ResourceAccessLevel.Team,
          },
        },
        ScopeType.TEAM,
        teamId,
      );
      expect(teamRole.scope).toBe(ScopeType.TEAM);
    });

    it("should add user to Team", async () => {
      const teamRole = await prisma.role.findFirst({
        where: { teamId: teamId, name: "Team Lead" },
      });

      // Membership fixture (production onboarding is invite-driven).
      await prisma.teamUser.upsert({
        where: { userProfileId: memberId },
        create: { userProfileId: memberId, teamId, roleId: teamRole!.id },
        update: { teamId, roleId: teamRole!.id },
      });

      const teamUser = await prisma.teamUser.findUnique({
        where: { userProfileId: memberId },
        include: { team: true },
      });

      expect(teamUser).toBeDefined();
      expect(teamUser?.team.name).toBe("Alpha Squad");
    });

    it("should update Team name only", async () => {
      const updated = await teamService.update(
        {
          id: teamId,
          name: "Alpha Squad Renamed",
        },
        { scope: ScopeType.SYSTEM } as UserPayload,
      );

      expect(updated.name).toBe("Alpha Squad Renamed");

      const teamInDb = await prisma.team.findUnique({ where: { id: teamId } });
      expect(teamInDb?.name).toBe("Alpha Squad Renamed");
    });

  });

  describe("Deletion Guards", () => {
    it("should NOT allow deleting a user who is a organization owner", async () => {
      await expect(
        memberService.deleteUser(ownerId, {
          id: "someone-else",
          scope: ScopeType.SYSTEM,
        } as UserPayload),
      ).rejects.toThrow("Cannot delete user");
    });

  });

  describe("System Integrity", () => {
    it("should cascade delete", async () => {
      await campaignService.delete(orgId, {
        scope: ScopeType.SYSTEM,
      } as UserPayload);

      const camp = await prisma.organization.findUnique({
        where: { id: orgId },
      });
      expect(camp).toBeNull();

      const team = await prisma.team.findUnique({ where: { id: teamId } });
      expect(team).toBeNull();
    });
  });

});
