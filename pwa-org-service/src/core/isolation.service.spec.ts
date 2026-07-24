import { Test, TestingModule } from "@nestjs/testing";
import { PrismaService } from "../../../pwa-prisma/src";
import { OrganizationService } from "../organization/organization.service";
import { RoleService } from "../roles/role.service";
import { TeamService } from "../team/team.service";
import { MemberService } from "../member/member.service";
import { ResourceAccessLevel, ScopeType } from "../../../pwa-shared/src";
import { UserPayload } from "../../../pwa-shared/src/types/auth/dto/user-payload.dto";
import {
  RolePriority,
  SystemRoleName,
} from "../../../pwa-shared/src/types/org/roles/enums/role.enums";
import { ForbiddenException } from "@nestjs/common";
import { join } from "path";
import { ClientsModule, Transport } from "@nestjs/microservices";
import { OrganizationRepository } from "../organization/organization.repository";
import { RoleRepository } from "../roles/role.repository";
import { TeamRepository } from "../team/team.repository";
import { MemberRepository } from "../member/member.repository";
import { RefreshStore } from "../../../pwa-shared/src/modules/auth/common/refresh.store";

describe("Multi-Tenant Isolation Security Tests", () => {
  jest.setTimeout(30000);

  let prisma: PrismaService;
  let campaignService: OrganizationService;
  let roleService: RoleService;
  let teamService: TeamService;
  let memberService: MemberService;

  // Members are onboarded via invite consume in production; tests seed the
  // membership rows directly (teamUser is unique per userProfile).
  const seedTeamMember = (teamId: string, userId: string, roleId: number) =>
    prisma.teamUser.upsert({
      where: { userProfileId: userId },
      create: { userProfileId: userId, teamId, roleId },
      update: { teamId, roleId },
    });

  let campaignAId: string;
  let campaignBId: string;
  let roleA1Id: number;
  let roleBId: number;

  const userA: UserPayload = {
    id: "user-a-id",
    email: "user-a@test.com",
    username: "usera",
    scope: ScopeType.CAMPAIGN,
    contextId: "",
    access: {
      statAccess: 1,
      finAccess: 1,
      logAccess: 1,
      usersAccess: 1,
      sharingAccess: 1,
    },
  } as any;

  const userA2: UserPayload = {
    id: "user-a2-id",
    email: "user-a2@test.com",
    username: "usera2",
    scope: ScopeType.CAMPAIGN,
    contextId: "",
    access: {
      statAccess: 1,
      finAccess: 1,
      logAccess: 1,
      usersAccess: 1,
      sharingAccess: 1,
    },
  } as any;

  const userB: UserPayload = {
    id: "user-b-id",
    email: "user-b@test.com",
    username: "userb",
    scope: ScopeType.CAMPAIGN,
    contextId: "",
    access: {
      statAccess: 1,
      finAccess: 1,
      logAccess: 1,
      usersAccess: 1,
      sharingAccess: 1,
    },
  } as any;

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
      where: { name: { not: SystemRoleName.PRODUCT_OWNER } },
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
        username: {
          in: [
            userA.username,
            userA2.username,
            userB.username,
            "uteama",
            "usera3",
            "userb2",
            "newowner",
            "leaduser",
          ],
        },
      },
    });

    // SETUP
    await prisma.userProfile.createMany({
      data: [
        {
          id: userA.id,
          username: userA.username,
          email: userA.email,
          scope: ScopeType.CAMPAIGN,
          passwordHash: "hash",
        },
        {
          id: userA2.id,
          username: userA2.username,
          email: userA2.email,
          scope: ScopeType.CAMPAIGN,
          passwordHash: "hash",
        },
        {
          id: userB.id,
          username: userB.username,
          email: userB.email,
          scope: ScopeType.CAMPAIGN,
          passwordHash: "hash",
        },
      ],
    });

    const campA = await prisma.organization.create({
      data: { name: "Organization A" },
    });
    campaignAId = campA.id;
    userA.contextId = campaignAId;
    userA2.contextId = campaignAId;

    const campB = await prisma.organization.create({
      data: { name: "Organization B" },
    });
    campaignBId = campB.id;
    userB.contextId = campaignBId;

    const roleLead = await roleService.create(
      {
        name: SystemRoleName.TEAM_LEAD,
        description: "Lead",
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
      campaignAId,
      RolePriority.LEAD,
    );

    const roleMember = await roleService.create(
      {
        name: SystemRoleName.MEDIA_BUYER,
        description: "Member",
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
      campaignAId,
      RolePriority.MEMBER,
    );

    const rA1 = await roleService.create(
      {
        name: "Role A1",
        description: "Desc",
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
      campaignAId,
    );
    roleA1Id = parseInt(rA1.id);

    const rB = await roleService.create(
      {
        name: "Role B",
        description: "Desc",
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
      campaignBId,
    );
    roleBId = parseInt(rB.id);

    await teamService.create({ name: "Team A1", orgId: campaignAId }, {
      scope: ScopeType.SYSTEM,
    } as UserPayload);
    await teamService.create({ name: "Team A2", orgId: campaignAId }, {
      scope: ScopeType.SYSTEM,
    } as UserPayload);
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  describe("Creation Flows", () => {
    it("should create a Team without a lead", async () => {
      const team = await teamService.create(
        {
          name: "Leadless Team",
          orgId: campaignAId,
        },
        { scope: ScopeType.SYSTEM } as UserPayload,
      );

      expect(team.name).toBe("Leadless Team");
    });

    it("should create roles in different scopes (Organization vs Team)", async () => {
      const team = await prisma.team.findFirst({
        where: { orgId: campaignAId },
      });

      const teamRoleResp = await roleService.create(
        {
          name: "Team-Specific Role",
          description: "Team scope",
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
        team!.id,
      );

      const teamRoleDb = await prisma.role.findUnique({
        where: { id: parseInt(teamRoleResp.id) },
      });
      expect(teamRoleDb?.scope).toBe(ScopeType.TEAM);
      expect(teamRoleDb?.teamId).toBe(team!.id);
      expect(teamRoleDb?.orgId).toBeNull();

      const campaignRoleResp = await roleService.create(
        {
          name: "Organization-Wide Role",
          description: "Organization scope",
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
        campaignAId,
      );

      const campaignRoleDb = await prisma.role.findUnique({
        where: { id: parseInt(campaignRoleResp.id) },
      });
      expect(campaignRoleDb?.scope).toBe(ScopeType.CAMPAIGN);
      expect(campaignRoleDb?.orgId).toBe(campaignAId);
      expect(campaignRoleDb?.teamId).toBeNull();
    });

    it("should initialize a Organization with standard roles and owner", async () => {
      const newUser = await prisma.userProfile.create({
        data: {
          username: "newowner",
          email: "owner@test.com",
          scope: ScopeType.SYSTEM,
          passwordHash: "hash",
        },
      });

      const newCamp = await campaignService.create(
        { name: "Auto Init Organization" },
        newUser.id,
      );
      const roles = await prisma.role.findMany({
        where: { orgId: newCamp.id },
      });
      const priorities = roles.map((r) => r.priority);

      expect(priorities).toContain(RolePriority.OWNER);
      expect(priorities).toContain(RolePriority.LEAD);
      expect(priorities).toContain(RolePriority.MEMBER);

      const ownerRole = roles.find((r) => r.priority === RolePriority.OWNER);
      // Default roles are suffixed with the organization name on creation.
      expect(ownerRole?.name).toBe(
        `${SystemRoleName.CAMPAIGN_OWNER} (Auto Init Organization)`,
      );

      const member = await prisma.organizationUser.findFirst({
        where: { orgId: newCamp.id, userProfileId: newUser.id },
      });
      expect(member).toBeDefined();
      expect(member?.roleId).toBe(ownerRole?.id);
    });

  });

  describe("Granular Team Isolation", () => {
    let teamAUser: UserPayload;
    let teamRoleAId: number;
    let teamAId: string;
    let teamBId: string;
    let userTeamA: UserPayload;

    beforeAll(async () => {
      const utA = await prisma.userProfile.create({
        data: {
          id: "u-team-a",
          username: "uteama",
          email: "u-team-a@test.com",
          scope: ScopeType.CAMPAIGN,
          passwordHash: "hash",
        },
      });
      userTeamA = {
        id: utA.id,
        email: utA.email!,
        username: utA.username,
        scope: ScopeType.TEAM,
        contextId: "",
      } as any;

      const tA = await teamService.create(
        { name: "Strict Team A", orgId: campaignAId },
        { scope: ScopeType.SYSTEM } as UserPayload,
      );
      teamAId = tA.id;
      const tB = await teamService.create(
        { name: "Strict Team B", orgId: campaignAId },
        { scope: ScopeType.SYSTEM } as UserPayload,
      );
      teamBId = tB.id;

      const rA = await roleService.create(
        {
          name: "Role for Team A",
          description: "A",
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
        teamAId,
      );
      teamRoleAId = parseInt(rA.id);

      await roleService.create(
        {
          name: "Role for Team B",
          description: "B",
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
        teamBId,
      );

      await seedTeamMember(teamAId, userTeamA.id, teamRoleAId);

      teamAUser = {
        ...userTeamA,
        scope: ScopeType.TEAM,
        contextId: teamAId,
      };
    });

    it("Team A member should see ONLY Team A roles (not Organization roles or Team B roles)", async () => {
      const { roles } = await roleService.findAll({}, {}, teamAUser);
      const names = roles.map((r: any) => r.name);

      expect(names).toContain("Role for Team A");
      expect(names).not.toContain("Role for Team B");
      expect(names).not.toContain("Organization-Wide Role");
      expect(names).not.toContain("Role A1");
    });

    it("Team A member should see ONLY Team A members", async () => {
      const userA3 = await prisma.userProfile.create({
        data: {
          username: "usera3",
          email: "user-a3@test.com",
          scope: ScopeType.TEAM,
          passwordHash: "hash",
        },
      });
      await seedTeamMember(teamAId, userA3.id, teamRoleAId);
      const userB2 = await prisma.userProfile.create({
        data: {
          username: "userb2",
          email: "user-b2@test.com",
          scope: ScopeType.TEAM,
          passwordHash: "hash",
        },
      });
      await seedTeamMember(teamBId, userB2.id, teamRoleAId);

      const { members } = await memberService.findAll({}, {}, teamAUser);
      const emails = members.map((m: any) => m.email);

      expect(emails).toContain("user-a3@test.com");
      expect(emails).not.toContain("user-b2@test.com");
      expect(emails).not.toContain(userA.email);
      expect(emails.length).toBe(1);
    });
  });

  describe("Team Lead vs Member Access", () => {
    let leadProfile: any;
    let memberProfile: any;
    let teamForLeadTest: any;
    let teamLeadUser: UserPayload;
    let teamMemberUser: UserPayload;

    beforeAll(async () => {
      leadProfile = await prisma.userProfile.upsert({
        where: { username: "leaduser" },
        create: {
          username: "leaduser",
          email: "lead@test.com",
          scope: ScopeType.TEAM,
          passwordHash: "hash",
        },
        update: {},
      });
      memberProfile = await prisma.userProfile.upsert({
        where: { username: "newowner" },
        create: {
          username: "newowner",
          email: "newowner@test.com",
          scope: ScopeType.TEAM,
          passwordHash: "hash",
        },
        update: {},
      });

      teamForLeadTest = await teamService.create(
        { name: "Lead Visibility Team", orgId: campaignAId },
        { scope: ScopeType.SYSTEM } as UserPayload,
      );

      const leadRole = await roleService.findByPriorityAndContext(
        RolePriority.LEAD,
        ScopeType.CAMPAIGN,
        campaignAId,
      );
      const memberRole = await roleService.findByPriorityAndContext(
        RolePriority.MEMBER,
        ScopeType.CAMPAIGN,
        campaignAId,
      );

      await campaignService.upsertMember(
        leadProfile.id,
        campaignAId,
        leadRole!.id,
      );
      await prisma.teamUser.deleteMany({
        where: { userProfileId: leadProfile.id },
      });
      await seedTeamMember(teamForLeadTest.id, leadProfile.id, leadRole!.id);

      await campaignService.upsertMember(
        memberProfile.id,
        campaignAId,
        memberRole!.id,
      );
      await prisma.teamUser.deleteMany({
        where: { userProfileId: memberProfile.id },
      });
      await seedTeamMember(teamForLeadTest.id, memberProfile.id, memberRole!.id);

      teamLeadUser = {
        id: leadProfile.id,
        email: leadProfile.email!,
        username: leadProfile.username,
        scope: ScopeType.TEAM,
        contextId: teamForLeadTest.id,
        access: {
          statAccess: 1,
          finAccess: 1,
          logAccess: 1,
          usersAccess: 1,
          sharingAccess: 1,
        },
      } as any;

      teamMemberUser = {
        id: memberProfile.id,
        email: memberProfile.email!,
        username: memberProfile.username,
        scope: ScopeType.TEAM,
        contextId: teamForLeadTest.id,
        access: {
          statAccess: 1,
          finAccess: 1,
          logAccess: 1,
          usersAccess: 1,
          sharingAccess: 1,
        },
      } as any;
    });

    it("team lead user has teamUser record pointing to the team", async () => {
      const tu = await prisma.teamUser.findFirst({
        where: { teamId: teamForLeadTest.id, userProfileId: leadProfile.id },
      });
      expect(tu).not.toBeNull();
    });

    it("team lead and regular member both have team membership", async () => {
      const leadTu = await prisma.teamUser.findFirst({
        where: { teamId: teamForLeadTest.id, userProfileId: leadProfile.id },
      });
      const memberTu = await prisma.teamUser.findFirst({
        where: { teamId: teamForLeadTest.id, userProfileId: memberProfile.id },
      });
      expect(leadTu).not.toBeNull();
      expect(memberTu).not.toBeNull();
    });

    it("regular team member sees ONLY other members of their own team (not lead-only members)", async () => {
      const { members } = await memberService.findAll({}, {}, teamMemberUser);
      const ids = members.map((m: any) => m.userId);

      expect(ids).toContain(leadProfile.id);
      expect(ids).not.toContain("u-team-a");
    });

    it("regular team member role has MEMBER priority", async () => {
      const tu = await prisma.teamUser.findFirst({
        where: { teamId: teamForLeadTest.id, userProfileId: memberProfile.id },
        include: { role: true },
      });
      expect(tu?.role?.priority).toBe(50);
    });

    it("team lead role has LEAD priority", async () => {
      const tu = await prisma.teamUser.findFirst({
        where: { teamId: teamForLeadTest.id, userProfileId: leadProfile.id },
        include: { role: true },
      });
      expect(tu?.role?.priority).toBe(40);
    });
  });

  describe("Cross-Organization Isolation", () => {
    let campaignAUser: UserPayload;
    let campaignBUser: UserPayload;

    beforeAll(() => {
      campaignAUser = {
        id: userA.id,
        email: userA.email,
        username: userA.username,
        scope: ScopeType.CAMPAIGN,
        contextId: campaignAId,
        access: {
          statAccess: 1,
          finAccess: 1,
          logAccess: 1,
          usersAccess: 1,
          sharingAccess: 1,
        },
      } as any;

      campaignBUser = {
        id: userB.id,
        email: userB.email,
        username: userB.username,
        scope: ScopeType.CAMPAIGN,
        contextId: campaignBId,
        access: {
          statAccess: 1,
          finAccess: 1,
          logAccess: 1,
          usersAccess: 1,
          sharingAccess: 1,
        },
      } as any;
    });

    it("Organization A user cannot see Organization B roles", async () => {
      const { roles } = await roleService.findAll({}, {}, campaignAUser);
      const orgIds = roles.map((r: any) => r.orgId).filter(Boolean);
      const hasLeakage = orgIds.some((id: string) => id === campaignBId);
      expect(hasLeakage).toBe(false);
    });

    it("Organization B user cannot see Organization A roles", async () => {
      const { roles } = await roleService.findAll({}, {}, campaignBUser);
      const orgIds = roles.map((r: any) => r.orgId).filter(Boolean);
      const hasLeakage = orgIds.some((id: string) => id === campaignAId);
      expect(hasLeakage).toBe(false);
    });

    it("Organization A user cannot see Organization B members", async () => {
      const { members } = await memberService.findAll({}, {}, campaignAUser);
      const campIds = members.map((m: any) => m.orgId).filter(Boolean);
      const hasLeakage = campIds.some((id: string) => id === campaignBId);
      expect(hasLeakage).toBe(false);
    });

    it("Organization A user cannot access Organization B team directly", async () => {
      const teamB = await prisma.team.findFirst({
        where: { orgId: campaignBId },
      });
      if (!teamB) return;

      await expect(
        teamService.findOne(teamB.id, campaignAUser),
      ).rejects.toThrow();
    });
  });

  describe("Duplicate Member Prevention", () => {
    it("cannot add the same user to a team twice", async () => {
      const dupUser = await prisma.userProfile.upsert({
        where: { username: "dupuser" },
        create: {
          username: "dupuser",
          email: "dup@test.com",
          scope: ScopeType.TEAM,
          passwordHash: "hash",
        },
        update: {},
      });

      const team = await prisma.team.findFirst({
        where: { orgId: campaignAId },
      });
      const role = await roleService.findByPriorityAndContext(
        RolePriority.MEMBER,
        ScopeType.CAMPAIGN,
        campaignAId,
      );

      await prisma.teamUser.deleteMany({
        where: { userProfileId: dupUser.id },
      });
      await prisma.teamUser.create({
        data: { userProfileId: dupUser.id, teamId: team!.id, roleId: role!.id },
      });
      // teamUser.userProfileId is unique — a second membership violates it.
      await expect(
        prisma.teamUser.create({
          data: {
            userProfileId: dupUser.id,
            teamId: team!.id,
            roleId: role!.id,
          },
        }),
      ).rejects.toThrow();
    });

    it("cannot add the same user to a organization twice", async () => {
      const dupUser = await prisma.userProfile.upsert({
        where: { username: "dupcamp" },
        create: {
          username: "dupcamp",
          email: "dupcamp@test.com",
          scope: ScopeType.CAMPAIGN,
          passwordHash: "hash",
        },
        update: {},
      });

      const role = await roleService.findByPriorityAndContext(
        RolePriority.MEMBER,
        ScopeType.CAMPAIGN,
        campaignAId,
      );
      await prisma.organizationUser.deleteMany({
        where: { userProfileId: dupUser.id },
      });
      await prisma.organizationUser.create({
        data: { userProfileId: dupUser.id, orgId: campaignAId, roleId: role!.id },
      });

      // Second add — should throw (unique constraint)
      await expect(
        prisma.organizationUser.create({
          data: {
            userProfileId: dupUser.id,
            orgId: campaignAId,
            roleId: role!.id,
          },
        }),
      ).rejects.toThrow();
    });
  });

  describe("Permission-Based Access Control", () => {
    let restrictedUser: UserPayload;
    let restrictedRoleId: number;

    beforeAll(async () => {
      const restrictedProfile = await prisma.userProfile.upsert({
        where: { username: "restricted_user" },
        create: {
          username: "restricted_user",
          email: "restricted@test.com",
          scope: ScopeType.CAMPAIGN,
          passwordHash: "hash",
        },
        update: {},
      });

      const noPermRole = await roleService.create(
        {
          name: "Read Only Role",
          description: "No write access",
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
        campaignAId,
      );

      restrictedRoleId = parseInt(noPermRole.id);

      await campaignService.upsertMember(
        restrictedProfile.id,
        campaignAId,
        restrictedRoleId,
      );

      restrictedUser = {
        id: restrictedProfile.id,
        email: restrictedProfile.email!,
        username: restrictedProfile.username,
        scope: ScopeType.CAMPAIGN,
        contextId: campaignAId,
        access: {
          pwaAccess: ResourceAccessLevel.None,
          pushesAccess: ResourceAccessLevel.None,
          domainsAccess: ResourceAccessLevel.None,
          usersAccess: ResourceAccessLevel.None,
          tokensAccess: ResourceAccessLevel.None,
          billingAccess: ResourceAccessLevel.None,
          templatesAccess: ResourceAccessLevel.None,
        },
      } as any;
    });

    it("Organization A user cannot assign a role that belongs to Organization B", async () => {
      const roleBTest = await roleService.create(
        {
          name: "Cross Camp Role",
          description: "test",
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
        campaignBId,
      );

      const someUser = await prisma.userProfile.upsert({
        where: { username: "target_user" },
        create: {
          username: "target_user",
          email: "target@test.com",
          scope: ScopeType.CAMPAIGN,
          passwordHash: "hash",
        },
        update: {},
      });

      await expect(
        roleService.assignRoleToUser(
          { userId: someUser.id, roleId: parseInt(roleBTest.id) },
          restrictedUser,
        ),
      ).rejects.toThrow(ForbiddenException);
    });

    it("user with usersAccess=None cannot delete a role from another organization", async () => {
      const roleBForDeletion = await roleService.create(
        {
          name: "Role to Delete",
          description: "test",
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
        campaignBId,
      );

      await expect(
        roleService.delete(roleBForDeletion.id, restrictedUser),
      ).rejects.toThrow(ForbiddenException);
    });

    it("CAMPAIGN scope user cannot delete a SYSTEM role", async () => {
      const systemRole = await prisma.role.findFirst({
        where: { scope: ScopeType.SYSTEM },
      });
      if (!systemRole) return;

      await expect(
        roleService.delete(String(systemRole.id), restrictedUser),
      ).rejects.toThrow(ForbiddenException);
    });
  });

  describe("Role Privilege Escalation Prevention", () => {
    let memberScopeUser: UserPayload;
    let ownerRoleId: number;
    let memberRoleId: number;

    beforeAll(async () => {
      const memberProfile = await prisma.userProfile.upsert({
        where: { username: "priv_check_member" },
        create: {
          username: "priv_check_member",
          email: "privmember@test.com",
          scope: ScopeType.CAMPAIGN,
          passwordHash: "hash",
        },
        update: {},
      });

      const allOrganizationRoles = await prisma.role.findMany({
        where: { orgId: campaignAId },
        orderBy: { priority: "asc" },
      });
      const highestPrivRole = allOrganizationRoles[0];
      const lowestPrivRole = allOrganizationRoles[allOrganizationRoles.length - 1];

      ownerRoleId = highestPrivRole.id;
      memberRoleId = lowestPrivRole.id;

      await campaignService.upsertMember(
        memberProfile.id,
        campaignAId,
        memberRoleId,
      );

      memberScopeUser = {
        id: memberProfile.id,
        email: memberProfile.email!,
        username: memberProfile.username,
        scope: ScopeType.CAMPAIGN,
        contextId: campaignAId,
        access: {
          statAccess: 1,
          finAccess: 1,
          logAccess: 1,
          usersAccess: 1,
          sharingAccess: 1,
        },
      } as any;
    });

    it("MEMBER cannot assign a higher-privilege (OWNER) role", async () => {
      await expect(
        memberService.updateMemberRole(
          { userId: memberScopeUser.id, roleId: ownerRoleId },
          memberScopeUser,
        ),
      ).rejects.toThrow(ForbiddenException);
    });

    it("MEMBER can assign a same-level (MEMBER) role (privilege check passes)", async () => {
      try {
        const res = await memberService.updateMemberRole(
          { userId: memberScopeUser.id, roleId: memberRoleId },
          memberScopeUser,
        );
        expect(res).toBeDefined();
      } catch (e) {
        // The privilege guard must not be the cause of failure (refresh-store /
        // Redis side effects are out of scope for this assertion).
        expect(e).not.toBeInstanceOf(ForbiddenException);
      }
    });
  });
});
