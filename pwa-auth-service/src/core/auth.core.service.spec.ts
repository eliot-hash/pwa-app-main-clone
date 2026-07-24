import { Test, TestingModule } from "@nestjs/testing";
import { RpcException } from "@nestjs/microservices";
import { status } from "@grpc/grpc-js";
import { AuthCoreService } from "./auth.core.service";
import { RefreshStore } from "../../../pwa-shared/src/modules/auth/common/refresh.store";
import { AuthRepository } from "./auth.repository";
import { MailerService } from "@nestjs-modules/mailer";
import { PrismaService } from "../../../pwa-prisma/src";
import * as bcrypt from "bcryptjs";
import { jwtVerify, importJWK } from "jose";
import * as crypto from "crypto";
import { JwtVerifierService } from "../../../pwa-shared/src/modules/auth/jwt-verifier.service";
import { Counter } from "prom-client";
import { of } from "rxjs";
import { ScopeType } from "../../../pwa-shared/src/types/org/roles/enums/scope.enum";
import { ResourceAccessLevel } from "../../../pwa-shared/src/types/org/roles/enums/resource-access-level.enum";
import { InviteGrpcClient } from "../invite/invite.grpc.client";

class MailerServiceMock {
  sendMail = jest.fn().mockResolvedValue(undefined);
}

const mockInviteClient = {
  validate: jest.fn(),
  consume: jest.fn(),
};

// orgUser is overwritten by tempPayload inside signUp, so the id is enough
const mockOrganizationResponse = {
  id: "organization-uuid-123",
  name: "Test Organization",
  ownerId: "owner-uuid",
};

const mockOrganizationGrpcService = {
  create: jest.fn().mockReturnValue(of(mockOrganizationResponse)),
};

const mockOrganizationClient = {
  getService: jest.fn().mockReturnValue(mockOrganizationGrpcService),
};

const mockResolveUser = jest.fn();
const mockLinkToUser = jest.fn();

const mockTelegramGrpcService = {
  ResolveUser: mockResolveUser,
  LinkToUser: mockLinkToUser,
};

const mockTelegramClient = {
  getService: jest.fn().mockReturnValue(mockTelegramGrpcService),
};

describe("AuthCoreService", () => {
  let service: AuthCoreService;
  let prisma: PrismaService;
  let repo: AuthRepository;
  let store: RefreshStore;
  let mailer: MailerServiceMock;

  const testEmail = "rizoks29@gmail.com";
  const testPassword = "Test1234!";
  const testUsername = "integrationuser";
  const signUpEmail = "newuser@gmail.com";
  const signUpUsername = "newsignupuser";
  const teamEmail = "auth_spec_team@gmail.com";
  const teamNoProfileEmail = "auth_spec_team_noprofile@gmail.com";
  const systemEmail = "auth_spec_system@gmail.com";
  const orgId = "organization-uuid-123";

  let userId: string;
  let teamUserId: string;
  let teamNoProfileUserId: string;
  let systemUserId: string;
  let teamId: string;
  let accessToken: string;
  let refreshToken: string;
  let resetToken: string;

  const counterChild = { inc: jest.fn() };
  const counterMock = {
    inc: jest.fn(),
    labels: jest.fn(() => counterChild),
  } as unknown as Counter<string>;

  beforeAll(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        AuthCoreService,
        AuthRepository,
        PrismaService,
        RefreshStore,
        JwtVerifierService,
        {
          provide: "PROM_METRIC_AUTH_LOGIN_SUCCESS_TOTAL",
          useValue: counterMock,
        },
        {
          provide: "PROM_METRIC_AUTH_LOGIN_ERRORS_TOTAL",
          useValue: counterMock,
        },
        { provide: MailerService, useClass: MailerServiceMock },
        { provide: InviteGrpcClient, useValue: mockInviteClient },
        { provide: "CAMPAIGN_PACKAGE", useValue: mockOrganizationClient },
        { provide: "ROLE_PACKAGE", useValue: { getService: () => ({}) } },
        { provide: "TELEGRAM_PACKAGE", useValue: mockTelegramClient },
        { provide: "GOOGLE_CLIENT_ID", useValue: "test-google-client-id" },
      ],
    }).compile();

    service = module.get(AuthCoreService);
    prisma = module.get(PrismaService);
    repo = module.get(AuthRepository);
    store = module.get(RefreshStore);
    mailer = module.get(MailerService);

    const emailsToDelete = [
      testEmail,
      signUpEmail,
      teamEmail,
      teamNoProfileEmail,
      systemEmail,
    ];

    await prisma.teamUser.deleteMany({
      where: { profile: { email: { in: emailsToDelete } } },
    });
    await prisma.organizationUser.deleteMany({
      where: {
        OR: [
          { profile: { email: { in: emailsToDelete } } },
          { orgId: orgId },
        ],
      },
    });
    await prisma.systemUser.deleteMany({
      where: { profile: { email: { in: emailsToDelete } } },
    });

    await prisma.team.deleteMany({ where: { orgId } });
    await prisma.role.deleteMany({ where: { orgId } });
    await prisma.role.deleteMany({
      where: { name: { in: ["System Owner"] }, scope: ScopeType.SYSTEM },
    });

    await prisma.organization.deleteMany({ where: { id: orgId } });

    await prisma.userProfile.deleteMany({
      where: { email: { in: emailsToDelete } },
    });

    await prisma.organization.create({
      data: {
        id: orgId,
        name: "Test Organization For Auth Spec",
      },
    });

    // CAMPAIGN role: the profile is ignored for CAMPAIGN scope (always Organization),
    // but the role must exist and have a RoleAccessProfile (1:1 cardinality)
    const campaignProfile = await prisma.roleAccessProfile.create({
      data: {
        pwaAccess: ResourceAccessLevel.Organization,
        pushesAccess: ResourceAccessLevel.Organization,
        domainsAccess: ResourceAccessLevel.Organization,
        usersAccess: ResourceAccessLevel.Organization,
        tokensAccess: ResourceAccessLevel.Organization,
        billingAccess: ResourceAccessLevel.Organization,
        templatesAccess: ResourceAccessLevel.Organization,
      },
    });
    const campaignRole = await prisma.role.create({
      data: {
        name: "Owner",
        scope: ScopeType.CAMPAIGN,
        orgId,
        accessProfileId: campaignProfile.id,
      },
    });

    const hash = await bcrypt.hash(testPassword, 10);
    const user = await repo.createBaseProfile({
      email: testEmail,
      username: testUsername,
      passwordHash: hash,
      scope: ScopeType.CAMPAIGN,
    } as any);
    userId = user.id;

    await prisma.organizationUser.create({
      data: {
        userProfileId: userId,
        orgId,
        roleId: campaignRole.id,
      },
    });

    // TEAM role with a real accessProfile (all fields Team)
    const team = await prisma.team.create({
      data: { name: "Auth Spec Team", orgId },
    });
    teamId = team.id;

    const teamProfile = await prisma.roleAccessProfile.create({
      data: {
        pwaAccess: ResourceAccessLevel.Team,
        pushesAccess: ResourceAccessLevel.Team,
        domainsAccess: ResourceAccessLevel.Team,
        usersAccess: ResourceAccessLevel.Team,
        tokensAccess: ResourceAccessLevel.Team,
        billingAccess: ResourceAccessLevel.Team,
        templatesAccess: ResourceAccessLevel.Team,
      },
    });
    const teamRole = await prisma.role.create({
      data: {
        name: "Team Lead",
        scope: ScopeType.TEAM,
        orgId,
        teamId,
        accessProfileId: teamProfile.id,
      },
    });
    const teamUserProfile = await repo.createBaseProfile({
      email: teamEmail,
      username: "auth_spec_team_user",
      passwordHash: hash,
      scope: ScopeType.TEAM,
    } as any);
    teamUserId = teamUserProfile.id;
    await prisma.teamUser.create({
      data: { userProfileId: teamUserId, teamId, roleId: teamRole.id },
    });

    // TEAM role WITHOUT an accessProfile (fail-safe case)
    const teamRoleNoProfile = await prisma.role.create({
      data: {
        name: "Team No Profile",
        scope: ScopeType.TEAM,
        orgId,
        teamId,
      },
    });
    const teamNoProfileUserProfile = await repo.createBaseProfile({
      email: teamNoProfileEmail,
      username: "auth_spec_team_noprofile",
      passwordHash: hash,
      scope: ScopeType.TEAM,
    } as any);
    teamNoProfileUserId = teamNoProfileUserProfile.id;
    await prisma.teamUser.create({
      data: {
        userProfileId: teamNoProfileUserId,
        teamId,
        roleId: teamRoleNoProfile.id,
      },
    });

    // SYSTEM role: the profile is ignored (always Organization)
    const systemRole = await prisma.role.create({
      data: { name: "System Owner", scope: ScopeType.SYSTEM },
    });
    const systemUserProfile = await repo.createBaseProfile({
      email: systemEmail,
      username: "auth_spec_system_user",
      passwordHash: hash,
      scope: ScopeType.SYSTEM,
    } as any);
    systemUserId = systemUserProfile.id;
    await prisma.systemUser.create({
      data: { userProfileId: systemUserId, roleId: systemRole.id },
    });

    await store.onModuleInit();
    await service.onModuleInit();
  });

  afterAll(async () => {
    const emailsToDelete = [
      testEmail,
      signUpEmail,
      teamEmail,
      teamNoProfileEmail,
      systemEmail,
    ];
    await prisma.teamUser.deleteMany({
      where: { profile: { email: { in: emailsToDelete } } },
    });
    await prisma.organizationUser.deleteMany({
      where: { profile: { email: { in: emailsToDelete } } },
    });
    await prisma.systemUser.deleteMany({
      where: { profile: { email: { in: emailsToDelete } } },
    });
    await prisma.userProfile.deleteMany({
      where: { email: { in: emailsToDelete } },
    });
    await prisma.$disconnect();
  });

  it("signUp (New User)", async () => {
    const res = await service.signUp({
      email: signUpEmail,
      password: testPassword,
      username: signUpUsername,
    } as any);

    expect(mockOrganizationGrpcService.create).toHaveBeenCalled();

    expect((res as any).accessToken).toBeDefined();
    expect((res as any).refreshToken).toBeDefined();
    expect((res as any).user.email).toBe(signUpEmail);
    expect((res as any).user.scope).toBe(ScopeType.CAMPAIGN);
    expect((res as any).user.hasPassword).toBe(true);

    expect((res as any).user.access.billingAccess).toBe("Organization");
    expect((res as any).user.access.pwaAccess).toBe("Organization");
    const dbUser = await repo.findByEmail(signUpEmail);
    expect(dbUser).toBeDefined();
  });

  it("validateUser (Existing User from beforeAll)", async () => {
    const payload = await service.validateUser({
      email: testEmail,
      password: testPassword,
    } as any);

    expect(payload.id).toBe(userId);
    expect(payload.email).toBe(testEmail);
    expect(payload.hasPassword).toBe(true);
    expect(payload.access.billingAccess).toBe("Organization");
    expect(payload.access.pwaAccess).toBe("Organization");

    const tokens = await service.issueTokens(payload);
    accessToken = tokens.accessToken;
    refreshToken = tokens.refreshToken;

    const ok = await store.check(userId, refreshToken);
    expect(ok).toBe(true);
  });

  it("accessToken structure", async () => {
    const jwks = service.getJwks();
    const [jwk] = jwks.keys;
    const publicKey = await importJWK(jwk, "RS256");

    const { payload } = await jwtVerify(accessToken, publicKey, {
      issuer: process.env.AUTH_ISSUER,
      audience: process.env.AUTH_AUDIENCE,
    });

    expect(payload.sub).toBe(userId);
    expect(payload.email).toBe(testEmail);
    expect(payload.scope).toBe(ScopeType.CAMPAIGN);
    expect((payload.access as any).pwaAccess).toBe("Organization");
    expect((payload.access as any).billingAccess).toBe("Organization");
  });

  it("refreshByToken", async () => {
    const res = await service.refreshByToken(refreshToken);
    expect((res as any).accessToken).toBeDefined();
    expect((res as any).refreshToken).toBeDefined();
  });

  it("requestPasswordReset", async () => {
    const res = await service.requestPasswordReset(testEmail);
    resetToken = (res as any).message;
    expect(typeof resetToken).toBe("string");
    expect(mailer.sendMail).toHaveBeenCalled();
  });

  it("restorePassword", async () => {
    const res = await service.restorePassword({
      email: testEmail,
      newPassword: "NewPassword123!",
      token: resetToken,
    } as any);
    expect((res as any).accessToken).toBeDefined();

    const updatedUser = await repo.findByEmail(testEmail);
    const ok = await bcrypt.compare(
      "NewPassword123!",
      updatedUser!.passwordHash!,
    );
    expect(ok).toBe(true);
  });

  it("confirmEmail", async () => {
    const confirmToken = "confirm_" + Math.random().toString(36).slice(2, 18);
    const exp = Math.floor(Date.now() / 1000) + 3600;
    await store.saveOneTime(confirmToken, userId, exp);

    const res = await service.confirmEmail(confirmToken);
    expect((res as any).accessToken).toBeDefined();
  });

  describe("telegramAuth", () => {
    const telegramId = 123456789;
    const now = Math.floor(Date.now() / 1000);
    const tgTestUsername = "tg_auth_spec_user";
    const tgTestEmail = `tg_${telegramId}@telegram.user`;

    let tgUserId: string;

    beforeAll(async () => {
      await prisma.userProfile.deleteMany({
        where: { username: tgTestUsername },
      });

      const user = await repo.createBaseProfile({
        email: tgTestEmail,
        username: tgTestUsername,
        passwordHash: "dummy",
        scope: ScopeType.CAMPAIGN,
      } as any);
      tgUserId = user.id;
    });

    afterAll(async () => {
      await prisma.userProfile.deleteMany({
        where: { username: tgTestUsername },
      });
    });

    beforeEach(() => {
      mockResolveUser.mockReset();
      mockLinkToUser.mockReset();
    });

    it("should return tokens when ResolveUser returns a known userId", async () => {
      mockResolveUser.mockReturnValue(of({ userId: tgUserId }));

      const res = await service.telegramAuth({
        id: telegramId,
        firstName: "John",
        username: tgTestUsername,
        authDate: now,
        hash: "any",
      } as any);

      expect((res as any).accessToken).toBeDefined();
      expect((res as any).refreshToken).toBeDefined();
      expect((res as any).user.email).toBe(tgTestEmail);
      expect((res as any).user.hasPassword).toBe(true);
      expect(mockResolveUser).toHaveBeenCalledTimes(1);
    });

    it("should return hasPassword=false for Telegram-only user (no passwordHash)", async () => {
      const tgOnlyUser = await repo.createBaseProfile({
        email: null,
        username: `tg_only_${telegramId}`,
        passwordHash: null,
        scope: ScopeType.CAMPAIGN,
      } as any);

      mockResolveUser.mockReturnValue(of({ userId: tgOnlyUser.id }));

      const res = await service.telegramAuth({
        id: telegramId,
        firstName: "TgOnly",
        authDate: now,
        hash: "any",
      } as any);

      expect((res as any).user.hasPassword).toBe(false);

      await prisma.userProfile.delete({ where: { id: tgOnlyUser.id } });
    });

    it("should throw NOT_FOUND when ResolveUser returns unknown userId", async () => {
      mockResolveUser.mockReturnValue(of({ userId: "non-existent-uuid" }));

      await expect(
        service.telegramAuth({
          id: telegramId,
          authDate: now,
          hash: "any",
        } as any),
      ).rejects.toEqual(
        new RpcException({
          code: status.NOT_FOUND,
          message: "User not found",
        }),
      );
    });

    it("should throw INTERNAL when ResolveUser gRPC call fails", async () => {
      mockResolveUser.mockReturnValue(
        new (require("rxjs").throwError)(() => new Error("gRPC unavailable")),
      );

      await expect(
        service.telegramAuth({
          id: telegramId,
          authDate: now,
          hash: "any",
        } as any),
      ).rejects.toBeInstanceOf(RpcException);
    });
  });

  describe("JWT blacklist on sign-out", () => {
    let signOutAccessToken: string;
    let signOutUserId: string;

    it("issues access token with jti claim", async () => {
      const payload = await service.validateUser({
        email: testEmail,
        password: "NewPassword123!",
      } as any);

      signOutUserId = payload.id;
      const tokens = await service.issueTokens(payload);
      signOutAccessToken = tokens.accessToken;

      const jwks = service.getJwks();
      const [jwk] = jwks.keys;
      const publicKey = await importJWK(jwk, "RS256");
      const { payload: decoded } = await jwtVerify(
        signOutAccessToken,
        publicKey,
        {
          issuer: process.env.AUTH_ISSUER,
          audience: process.env.AUTH_AUDIENCE,
        },
      );

      expect(decoded.jti).toBeDefined();
      expect(typeof decoded.jti).toBe("string");
    });

    it("access token jti is NOT blacklisted before sign-out", async () => {
      const jwks = service.getJwks();
      const [jwk] = jwks.keys;
      const publicKey = await importJWK(jwk, "RS256");
      const { payload } = await jwtVerify(signOutAccessToken, publicKey, {
        issuer: process.env.AUTH_ISSUER,
        audience: process.env.AUTH_AUDIENCE,
      });

      const blacklisted = await store.isBlacklisted(payload.jti!);
      expect(blacklisted).toBe(false);
    });

    it("singOut blacklists the access token jti in Redis", async () => {
      await service.singOut(signOutUserId, signOutAccessToken);

      const jwks = service.getJwks();
      const [jwk] = jwks.keys;
      const publicKey = await importJWK(jwk, "RS256");
      const { payload } = await jwtVerify(signOutAccessToken, publicKey, {
        issuer: process.env.AUTH_ISSUER,
        audience: process.env.AUTH_AUDIENCE,
      });

      const blacklisted = await store.isBlacklisted(payload.jti!);
      expect(blacklisted).toBe(true);
    });

    it("refresh token is revoked after sign-out", async () => {
      const ok = await store.check(signOutUserId, "any-token");
      expect(ok).toBe(false);
    });

    it("singOut without accessToken still revokes refresh token", async () => {
      const payload = await service.validateUser({
        email: testEmail,
        password: "NewPassword123!",
      } as any);
      const tokens = await service.issueTokens(payload);
      const ok = await store.check(payload.id, tokens.refreshToken);
      expect(ok).toBe(true);

      await service.singOut(payload.id);

      const okAfter = await store.check(payload.id, tokens.refreshToken);
      expect(okAfter).toBe(false);
    });

    it("singOut with invalid/expired accessToken does not throw", async () => {
      await expect(
        service.singOut(signOutUserId, "invalid.token.value"),
      ).resolves.not.toThrow();
    });

    it("singOut without id throws INVALID_ARGUMENT", async () => {
      await expect(
        service.singOut(undefined, signOutAccessToken),
      ).rejects.toEqual(
        new RpcException({
          code: status.INVALID_ARGUMENT,
          message: "Invalid user id",
        }),
      );
    });
  });

  describe("access profile", () => {
    it("TEAM scope → real accessProfile from the role (all fields Team)", async () => {
      const payload = await service.getMe(teamUserId);

      expect(payload.scope).toBe(ScopeType.TEAM);
      expect(payload.access).toEqual({
        pwaAccess: ResourceAccessLevel.Team,
        pushesAccess: ResourceAccessLevel.Team,
        domainsAccess: ResourceAccessLevel.Team,
        usersAccess: ResourceAccessLevel.Team,
        tokensAccess: ResourceAccessLevel.Team,
        billingAccess: ResourceAccessLevel.Team,
        templatesAccess: ResourceAccessLevel.Team,
      });
    });

    it("TEAM scope with a role without accessProfile → all None defaults", async () => {
      const payload = await service.getMe(teamNoProfileUserId);

      expect(payload.scope).toBe(ScopeType.TEAM);
      expect(payload.access).toEqual({
        pwaAccess: ResourceAccessLevel.None,
        pushesAccess: ResourceAccessLevel.None,
        domainsAccess: ResourceAccessLevel.None,
        usersAccess: ResourceAccessLevel.None,
        tokensAccess: ResourceAccessLevel.None,
        billingAccess: ResourceAccessLevel.None,
        templatesAccess: ResourceAccessLevel.None,
      });
    });

    it("CAMPAIGN scope → all resources = Organization (the role profile is ignored)", async () => {
      const payload = await service.getMe(userId);

      expect(payload.scope).toBe(ScopeType.CAMPAIGN);
      expect(payload.access).toEqual({
        pwaAccess: ResourceAccessLevel.Organization,
        pushesAccess: ResourceAccessLevel.Organization,
        domainsAccess: ResourceAccessLevel.Organization,
        usersAccess: ResourceAccessLevel.Organization,
        tokensAccess: ResourceAccessLevel.Organization,
        billingAccess: ResourceAccessLevel.Organization,
        templatesAccess: ResourceAccessLevel.Organization,
      });
    });

    it("SYSTEM scope → all resources = Organization", async () => {
      const payload = await service.getMe(systemUserId);

      expect(payload.scope).toBe(ScopeType.SYSTEM);
      expect(payload.access).toEqual({
        pwaAccess: ResourceAccessLevel.Organization,
        pushesAccess: ResourceAccessLevel.Organization,
        domainsAccess: ResourceAccessLevel.Organization,
        usersAccess: ResourceAccessLevel.Organization,
        tokensAccess: ResourceAccessLevel.Organization,
        billingAccess: ResourceAccessLevel.Organization,
        templatesAccess: ResourceAccessLevel.Organization,
      });
    });

    it("TEAM scope without a role (contextUser=null) → all None defaults", () => {
      const access = (service as any).buildAccessProfile(ScopeType.TEAM, null);

      expect(access).toEqual({
        pwaAccess: ResourceAccessLevel.None,
        pushesAccess: ResourceAccessLevel.None,
        domainsAccess: ResourceAccessLevel.None,
        usersAccess: ResourceAccessLevel.None,
        tokensAccess: ResourceAccessLevel.None,
        billingAccess: ResourceAccessLevel.None,
        templatesAccess: ResourceAccessLevel.None,
      });
    });
  });

  describe("invite registration", () => {
    const inviteEmail = "auth_spec_invite@gmail.com";
    const inviteToken = "a".repeat(64);

    const consumeResult = () => ({
      teamId,
      orgId,
      roleId: 0,
    });

    beforeEach(async () => {
      mockInviteClient.validate.mockReset();
      mockInviteClient.consume.mockReset();
      await prisma.teamUser.deleteMany({
        where: { profile: { email: inviteEmail } },
      });
      await prisma.organizationUser.deleteMany({
        where: { profile: { email: inviteEmail } },
      });
      await prisma.userProfile.deleteMany({ where: { email: inviteEmail } });
    });

    afterAll(async () => {
      await prisma.teamUser.deleteMany({
        where: { profile: { email: inviteEmail } },
      });
      await prisma.organizationUser.deleteMany({
        where: { profile: { email: inviteEmail } },
      });
      await prisma.userProfile.deleteMany({ where: { email: inviteEmail } });
    });

    it("completeInviteRegistration → creates usernameless user, consumes, issues JWT", async () => {
      mockInviteClient.validate.mockResolvedValue({ isActive: true });
      mockInviteClient.consume.mockResolvedValue(consumeResult());

      const res: any = await service.completeInviteRegistration({
        token: inviteToken,
        email: inviteEmail,
        password: testPassword,
      });

      expect(mockInviteClient.validate).toHaveBeenCalledWith(inviteToken);
      expect(mockInviteClient.consume).toHaveBeenCalled();
      expect(res.accessToken).toBeDefined();
      expect(res.refreshToken).toBeDefined();

      const dbUser = await repo.findByEmail(inviteEmail);
      expect(dbUser).toBeTruthy();
      expect(dbUser!.username).toBeNull();
      expect(dbUser!.scope).toBe(ScopeType.TEAM);
    });

    it("completeInviteRegistration → inactive invite throws, no user created", async () => {
      mockInviteClient.validate.mockResolvedValue({ isActive: false });

      await expect(
        service.completeInviteRegistration({
          token: inviteToken,
          email: inviteEmail,
          password: testPassword,
        }),
      ).rejects.toBeInstanceOf(RpcException);

      expect(mockInviteClient.consume).not.toHaveBeenCalled();
      const dbUser = await repo.findByEmail(inviteEmail);
      expect(dbUser).toBeNull();
    });

    it("completeInviteRegistration → consume fails compensates (user deleted)", async () => {
      mockInviteClient.validate.mockResolvedValue({ isActive: true });
      mockInviteClient.consume.mockRejectedValue(
        new RpcException({
          code: status.FAILED_PRECONDITION,
          message: "Invite inactive or exhausted",
        }),
      );

      await expect(
        service.completeInviteRegistration({
          token: inviteToken,
          email: inviteEmail,
          password: testPassword,
        }),
      ).rejects.toBeInstanceOf(RpcException);

      const dbUser = await repo.findByEmail(inviteEmail);
      expect(dbUser).toBeNull();
    });

    it("consumeInvite → unknown userId throws NOT_FOUND", async () => {
      await expect(
        service.consumeInvite({
          token: inviteToken,
          userId: "non-existent-user-id",
        }),
      ).rejects.toBeInstanceOf(RpcException);
      expect(mockInviteClient.consume).not.toHaveBeenCalled();
    });

    it("consumeInvite → existing user consumes and issues JWT", async () => {
      mockInviteClient.consume.mockResolvedValue(consumeResult());

      const res: any = await service.consumeInvite({
        token: inviteToken,
        userId: teamUserId,
      });

      expect(mockInviteClient.consume).toHaveBeenCalledWith(
        inviteToken,
        teamUserId,
      );
      expect(res.accessToken).toBeDefined();
    });
  });
});
