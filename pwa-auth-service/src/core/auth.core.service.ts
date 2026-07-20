import { Inject, Injectable, Logger, OnModuleInit } from "@nestjs/common";
import {
  exportJWK,
  generateKeyPair,
  importJWK,
  importPKCS8,
  importSPKI,
  jwtVerify,
  SignJWT,
} from "jose";
import { ClientGrpc, RpcException } from "@nestjs/microservices";
import { Metadata, status } from "@grpc/grpc-js";
import * as bcrypt from "bcryptjs";
import * as crypto from "crypto";
import { MailerService } from "@nestjs-modules/mailer";
import { Counter } from "prom-client";
import { InjectMetric } from "@willsoto/nestjs-prometheus";
import { firstValueFrom, Observable } from "rxjs";
import { OAuth2Client } from "google-auth-library";

import { RefreshStore } from "../../../pwa-shared/src/modules/auth/common/refresh.store";
import { AuthRepository } from "./auth.repository";
import {
  RestorePasswordDto,
  SignInDto,
  SignUpDto,
} from "../../../pwa-shared/src";
import { ResourceAccessLevel } from "../../../pwa-shared/src/types/org/roles/enums/resource-access-level.enum";
import { TelegramAuthDto } from "../../../pwa-shared/src/types/auth/dto/telegram-auth.dto";
import { ScopeType } from "../../../pwa-shared/src/types/org/roles/enums/scope.enum";
import { JwtVerifierService } from "../../../pwa-shared/src/modules/auth/jwt-verifier.service";
import { UserPayload } from "../../../pwa-shared/src/types/auth/dto/user-payload.dto";
import { SignUpOrgDto } from "../../../pwa-shared/src/types/auth/dto/sing-up-org.dto";
import { GoogleAuthDto } from "../../../pwa-shared/src/types/auth/dto/google-auth.dto";
import { LinkGoogleDto } from "../../../pwa-shared/src/types/auth/dto/link-google.dto";
import { SetPasswordDto } from "../../../pwa-shared/src/types/auth/dto/set-password.dto";
import { CompleteInviteRegistrationDto } from "../../../pwa-shared/src/types/auth/dto/complete-invite-registration.dto";
import { ConsumeInviteDto } from "../../../pwa-shared/src/types/org/invite/consume-invite.dto";
import { InviteGrpcClient } from "../invite/invite.grpc.client";

interface TelegramGrpcService {
  ResolveUser(data: any, metadata?: Metadata): Observable<{ userId: string }>;
  LinkToUser(
    data: any,
    metadata?: Metadata,
  ): Observable<{ success: boolean; message: string }>;
}

interface CampaignGrpcService {
  create(
    data: { name: string; ownerId: string; description?: string },
    metadata?: any,
  ): Observable<any>;
}

@Injectable()
export class AuthCoreService implements OnModuleInit {
  private readonly logger = new Logger(AuthCoreService.name);
  private privateKey!: CryptoKey;
  private publicJwk!: any;
  private kid!: string;
  private campaignService!: CampaignGrpcService;
  private telegramService!: TelegramGrpcService;
  private readonly googleOAuth2Client = new OAuth2Client();

  constructor(
    @InjectMetric("auth_login_success_total")
    public loginSuccessCounter: Counter,
    @InjectMetric("auth_login_errors_total") public loginErrorCounter: Counter,
    private readonly store: RefreshStore,
    private readonly repo: AuthRepository,
    private readonly mailerService: MailerService,
    private readonly jwt: JwtVerifierService,
    private readonly inviteClient: InviteGrpcClient,
    @Inject("CAMPAIGN_PACKAGE") private campaignClient: ClientGrpc,
    @Inject("TELEGRAM_PACKAGE") private telegramClient: ClientGrpc,
    @Inject("GOOGLE_CLIENT_ID") private readonly googleClientId: string,
  ) {}

  async onModuleInit() {
    if (!this.googleClientId) {
      throw new Error(
        "GOOGLE_CLIENT_ID is not set — Google OAuth will not work",
      );
    }

    this.campaignService =
      this.campaignClient.getService<CampaignGrpcService>("CampaignService");
    this.telegramService =
      this.telegramClient.getService<TelegramGrpcService>("TelegramService");

    try {
      const privatePem = process.env.AUTH_PRIVATE_KEY_PEM;
      const publicPem = process.env.AUTH_PUBLIC_KEY_PEM;

      if (privatePem && publicPem) {
        this.privateKey = await importPKCS8(privatePem, "RS256");
        const publicKey = await importSPKI(publicPem, "RS256");
        this.publicJwk = await exportJWK(publicKey);
      } else {
        const { privateKey, publicKey } = await generateKeyPair("RS256");
        this.privateKey = privateKey;
        this.publicJwk = await exportJWK(publicKey);
      }

      this.kid = process.env.AUTH_KEY_ID ?? "dev-key";
      this.publicJwk.kid = this.kid;
      this.publicJwk.use = "sig";
      this.publicJwk.alg = "RS256";
    } catch {
      throw new RpcException({
        code: status.INTERNAL,
        message: "Failed to initialize keys",
      });
    }
  }

  getJwks() {
    return { keys: [this.publicJwk] };
  }

  async validateUser(input: SignInDto) {
    const { email, password } = input;
    const user = await this.repo.findByEmail(email);

    if (
      !user ||
      !(await bcrypt.compare(password, user.passwordHash as string))
    ) {
      this.loginErrorCounter.labels("email").inc();
      throw new RpcException({
        code: status.UNAUTHENTICATED,
        message: "Invalid credentials",
      });
    }

    this.loginSuccessCounter.labels("email").inc();

    let contextUser: any = null;
    if (user.scope === ScopeType.SYSTEM) contextUser = user.systemUser;
    else if (user.scope === ScopeType.CAMPAIGN) contextUser = user.campaignUser;
    else if (user.scope === ScopeType.TEAM) contextUser = user.teamUser;

    return this.mapUserToPayload(user, contextUser);
  }

  async issueTokens(user: UserPayload) {
    try {
      const now = Math.floor(Date.now() / 1000);
      const ISS = process.env.AUTH_ISSUER ?? "https://auth.local/";
      const AUD = process.env.AUTH_AUDIENCE ?? "api";

      const accessTtl = Number(process.env.AUTH_ACCESS_TTL ?? 900);
      const refreshTtl = Number(process.env.AUTH_REFRESH_TTL ?? 604800);

      const accessToken = await new SignJWT({
        sub: user.id,
        email: user.email,
        username: user.username,
        scope: user.scope,
        contextId: user.contextId,
        campaignId: user.campaignId,
        access: user.access,
      })
        .setProtectedHeader({ alg: "RS256", kid: this.kid, typ: "JWT" })
        .setIssuedAt(now)
        .setIssuer(ISS)
        .setAudience(AUD)
        .setExpirationTime(now + accessTtl)
        .setJti(crypto.randomUUID())
        .sign(this.privateKey);

      const refreshToken = await new SignJWT({ sub: user.id, typ: "refresh" })
        .setProtectedHeader({ alg: "RS256", kid: this.kid, typ: "JWT" })
        .setIssuedAt(now)
        .setIssuer(ISS)
        .setAudience("refresh")
        .setExpirationTime(now + refreshTtl)
        .sign(this.privateKey);

      await this.store.save(user.id, refreshToken, now + refreshTtl);

      return {
        accessToken,
        refreshToken,
        expiresIn: accessTtl,
        user,
      };
    } catch {
      throw new RpcException({
        code: status.INTERNAL,
        message: "Failed to issue tokens",
      });
    }
  }

  async refreshByToken(refreshToken: string) {
    if (!refreshToken) {
      throw new RpcException({
        code: status.UNAUTHENTICATED,
        message: "No refresh token provided",
      });
    }
    try {
      const pub = await importJWK(this.publicJwk, "RS256");
      const { payload } = await jwtVerify(refreshToken, pub, {
        audience: "refresh",
        issuer: process.env.AUTH_ISSUER ?? "https://auth.local/",
      });

      const ok = await this.store.check(String(payload.sub), refreshToken);
      if (!ok) {
        throw new RpcException({
          code: status.UNAUTHENTICATED,
          message: "Refresh token invalid or expired",
        });
      }

      const dbUser = await this.repo.findById(payload.sub!);
      if (!dbUser) {
        throw new RpcException({
          code: status.PERMISSION_DENIED,
          message: "User not found",
        });
      }

      let contextUser: any = null;
      if (dbUser.scope === ScopeType.SYSTEM) contextUser = dbUser.systemUser;
      else if (dbUser.scope === ScopeType.CAMPAIGN)
        contextUser = dbUser.campaignUser;
      else if (dbUser.scope === ScopeType.TEAM) contextUser = dbUser.teamUser;

      return this.issueTokens(this.mapUserToPayload(dbUser, contextUser));
    } catch (err: any) {
      if (err instanceof RpcException) throw err;
      if (
        err?.code === "ERR_JWS_SIGNATURE_VERIFICATION_FAILED" ||
        err?.code === "ERR_JWT_EXPIRED"
      ) {
        throw new RpcException({
          code: status.UNAUTHENTICATED,
          message: "Invalid or expired refresh token",
        });
      }
      throw new RpcException({
        code: status.UNKNOWN,
        message: "Token verification failed",
      });
    }
  }

  private async generateUniqueUsername(email: string): Promise<string> {
    const base = email.split("@")[0].replace(/[^a-zA-Z0-9_]/g, "_");
    let username = base;
    let attempt = 0;
    while ((await this.repo.findByUsername(username)) !== null) {
      attempt++;
      username = `${base}_${attempt}`;
    }
    return username;
  }

  async orgSignUp(dto: SignUpOrgDto) {
    const { email, password, scope } = dto;

    const emailRes = await this.repo.findByEmail(email);

    if (emailRes)
      throw new RpcException({
        code: status.ALREADY_EXISTS,
        message: "Email exists",
      });

    const username = await this.generateUniqueUsername(email);

    const hash = await bcrypt.hash(password, 10);

    try {
      const profile = await this.repo.createBaseProfile({
        email,
        username,
        passwordHash: hash,
        scope,
      });
      return {
        user: profile,
      };
    } catch (e) {
      throw new RpcException({
        code: status.INTERNAL,
        message: `Org Registration failed: ${(e as any).message}`,
      });
    }
  }

  async signUp(dto: SignUpDto) {
    const { email, password } = dto;
    const emailRes = await this.repo.findByEmail(email);

    if (emailRes)
      throw new RpcException({
        code: status.ALREADY_EXISTS,
        message: "Email exists",
      });

    const username = await this.generateUniqueUsername(email);

    const hash = await bcrypt.hash(password, 10);

    let profileId: string | null = null;
    try {
      const profile = await this.repo.createBaseProfile({
        email,
        username,
        passwordHash: hash,
        scope: ScopeType.CAMPAIGN,
      });
      profileId = profile.id;

      const tempPayload: UserPayload = {
        id: profile.id,
        email,
        username,
        scope: ScopeType.CAMPAIGN,
        access: this.fullOrganizationAccess(),
      };

      const { accessToken } = await this.issueTokens(tempPayload);
      const metadata = new Metadata();
      metadata.add("Authorization", `Bearer ${accessToken}`);

      const campaignResponse = await firstValueFrom(
        this.campaignService.create(
          {
            name: `${username}'s Campaign`,
            ownerId: profile.id,
          },
          metadata,
        ),
      );
      tempPayload.contextId = campaignResponse.id;
      campaignResponse.campaignUser = tempPayload;
      await this.sendConfirmationEmail(email, profile.id);
      return this.issueTokens(
        this.mapUserToPayload(profile, campaignResponse.campaignUser),
      );
    } catch (e) {
      console.error(e);
      if (profileId) {
        try {
          await this.repo.deleteUser(profileId);
        } catch (rollbackErr) {
          console.error("Failed to rollback user profile:", rollbackErr);
        }
      }
      throw new RpcException({
        code: status.INTERNAL,
        message: `Registration failed: ${(e as any).message}`,
      });
    }
  }

  /**
   * Invite-flow registration via email. Validates the invite (fail-fast,
   * light-leak), creates a usernameless active profile, then consumes the
   * invite in org-service (which atomically increments usedCount and creates
   * the Campaign/Team memberships). If consume fails the freshly-created
   * profile is compensated (deleted) so a failed attempt leaves no orphan.
   */
  async completeInviteRegistration(dto: CompleteInviteRegistrationDto) {
    const { token, email, password } = dto;

    const validation = await this.inviteClient.validate(token);
    if (!validation?.isActive) {
      throw new RpcException({
        code: status.INVALID_ARGUMENT,
        message: "Invite is inactive",
      });
    }

    const existing = await this.repo.findByEmail(email);
    if (existing) {
      throw new RpcException({
        code: status.ALREADY_EXISTS,
        message: "Email exists",
      });
    }

    const passwordHash = await bcrypt.hash(password, 10);
    const user = await this.repo.createUserNoUsername({ email, passwordHash });

    try {
      await this.inviteClient.consume(token, user.id);
    } catch (e) {
      // Compensate: the invite was never consumed, so the profile must not linger.
      try {
        await this.repo.deleteUser(user.id);
      } catch (rollbackErr) {
        this.logger.error(
          "Failed to rollback invite user profile",
          rollbackErr,
        );
      }
      throw e instanceof RpcException
        ? e
        : new RpcException({
            code: status.INVALID_ARGUMENT,
            message: "Invite is inactive",
          });
    }

    const fullUser = await this.repo.findById(user.id);
    return this.issueTokens(
      this.mapUserToPayload(fullUser, fullUser?.teamUser),
    );
  }

  /**
   * Invite-flow registration via OAuth (Google / Telegram). The user already
   * exists (resolved by the OAuth provider); consume is idempotent in
   * org-service, so a retried call returns the existing membership without
   * double-incrementing usedCount.
   */
  async consumeInvite(dto: ConsumeInviteDto) {
    const { token, userId } = dto;

    const user = await this.repo.findById(userId);
    if (!user) {
      throw new RpcException({
        code: status.NOT_FOUND,
        message: "User not found",
      });
    }

    await this.inviteClient.consume(token, userId);

    const fullUser = await this.repo.findById(userId);
    return this.issueTokens(
      this.mapUserToPayload(fullUser, fullUser?.teamUser),
    );
  }

  async singOut(id?: string, accessToken?: string) {
    if (!id)
      throw new RpcException({
        code: status.INVALID_ARGUMENT,
        message: "Invalid user id",
      });
    await this.store.revoke(id);
    if (accessToken) {
      try {
        const pub = await importJWK(this.publicJwk, "RS256");
        const { payload } = await jwtVerify(accessToken, pub, {
          issuer: process.env.AUTH_ISSUER ?? "https://auth.local/",
          audience: process.env.AUTH_AUDIENCE ?? "api",
        });
        if (payload.jti && payload.exp) {
          await this.store.blacklistToken(payload.jti, payload.exp);
        }
      } catch {
        // token already expired — no need to blacklist
      }
    }
  }

  async updateCreds(dto: {
    userId: string;
    email?: string;
    password?: string;
    username?: string;
  }) {
    const user = await this.repo.findById(dto.userId);
    if (!user)
      throw new RpcException({
        code: status.NOT_FOUND,
        message: "User not found",
      });

    const updateData: {
      email?: string;
      passwordHash?: string;
      username?: string;
    } = {};

    if (dto.username) {
      const existing = await this.repo.findByUsername(dto.username);
      if (existing && existing.id !== dto.userId) {
        throw new RpcException({
          code: status.ALREADY_EXISTS,
          message: "Username already in use",
        });
      }
      updateData.username = dto.username;
    }

    if (dto.email) {
      const existing = await this.repo.findByEmail(dto.email);
      if (existing && existing.id !== dto.userId) {
        throw new RpcException({
          code: status.ALREADY_EXISTS,
          message: "Email already in use",
        });
      }
      updateData.email = dto.email;
    }

    if (dto.password) {
      updateData.passwordHash = await bcrypt.hash(dto.password, 10);
    }

    if (Object.keys(updateData).length === 0) {
      throw new RpcException({
        code: status.INVALID_ARGUMENT,
        message: "No fields to update",
      });
    }

    const updated = await this.repo.updateCreds(dto.userId, updateData);
    return {
      userId: updated.id,
      email: updated.email ?? "",
      username: updated.username ?? "",
    };
  }

  async restorePassword(input: RestorePasswordDto) {
    const { email, newPassword, token } = input;
    const user = await this.repo.findByEmail(email);
    if (!user)
      throw new RpcException({
        code: status.NOT_FOUND,
        message: "User not found",
      });

    const storedUserId = await this.store.checkAndGetOneTime(token);
    if (storedUserId !== user.id)
      throw new RpcException({
        code: status.UNAUTHENTICATED,
        message: "Invalid token",
      });

    const hash = await bcrypt.hash(newPassword, 10);
    await this.repo.updatePassword(user.id, hash);
    await this.store.revoke(user.id);

    let contextUser: any = null;
    if (user.scope === ScopeType.SYSTEM) contextUser = user.systemUser;
    else if (user.scope === ScopeType.CAMPAIGN) contextUser = user.campaignUser;
    else if (user.scope === ScopeType.TEAM) contextUser = user.teamUser;

    return this.issueTokens(this.mapUserToPayload(user, contextUser));
  }

  async requestPasswordReset(email: string) {
    const user = await this.repo.findByEmail(email);
    if (!user || !user.email)
      throw new RpcException({
        code: status.NOT_FOUND,
        message: "User not found",
      });

    const token = crypto.randomBytes(32).toString("hex");
    const exp = Math.floor(Date.now() / 1000) + 3600;
    await this.store.saveOneTime(token, user.id, exp);

    const resetLink = `${process.env.FRONTEND_URL}/reset-password?token=${token}&email=${user.email}`;
    await this.mailerService.sendMail({
      to: user.email,
      subject: "Password Reset",
      html: `<p>Click <a href="${resetLink}">here</a> to reset password.</p>`,
    });
    return { message: token };
  }

  async confirmEmail(token: string) {
    const userId = await this.store.checkAndGetOneTime(token);
    if (!userId)
      throw new RpcException({
        code: status.NOT_FOUND,
        message: "Invalid token",
      });

    const user = await this.repo.findById(userId);
    if (!user)
      throw new RpcException({
        code: status.NOT_FOUND,
        message: "User not found",
      });

    const updated = await this.repo.markEmailConfirmed(user.id);

    const refreshedUser = await this.repo.findById(updated.id);

    let contextUser: any = null;
    if (refreshedUser) {
      if (refreshedUser.scope === ScopeType.SYSTEM)
        contextUser = refreshedUser.systemUser;
      else if (refreshedUser.scope === ScopeType.CAMPAIGN)
        contextUser = refreshedUser.campaignUser;
      else if (refreshedUser.scope === ScopeType.TEAM)
        contextUser = refreshedUser.teamUser;
    } else {
      throw new RpcException({
        code: status.NOT_FOUND,
        message: "User not found",
      });
    }

    return this.issueTokens(this.mapUserToPayload(refreshedUser, contextUser));
  }

  async validateToken(token: string) {
    if (!token)
      throw new RpcException({
        code: status.UNAUTHENTICATED,
        message: "Missing token",
      });

    try {
      const payload = await this.jwt.verify(token);
      const sub = String(payload.sub ?? "");

      if (!sub) {
        await this.store.revoke(String(sub));
        throw new RpcException({
          code: status.UNAUTHENTICATED,
          message: "Invalid token",
        });
      }

      if (payload.jti) {
        const blacklisted = await this.store.isBlacklisted(String(payload.jti));
        if (blacklisted) {
          throw new RpcException({
            code: status.UNAUTHENTICATED,
            message: "Token has been revoked",
          });
        }
      }

      const user = await this.repo.findById(sub);
      if (!user)
        throw new RpcException({
          code: status.PERMISSION_DENIED,
          message: "User not found",
        });

      let contextUser: any = null;
      if (user.scope === ScopeType.SYSTEM) contextUser = user.systemUser;
      else if (user.scope === ScopeType.CAMPAIGN)
        contextUser = user.campaignUser;
      else if (user.scope === ScopeType.TEAM) contextUser = user.teamUser;

      return this.mapUserToPayload(user, contextUser);
    } catch (e) {
      if (e instanceof RpcException) throw e;
      throw new RpcException({
        code: status.UNAUTHENTICATED,
        message: "Token validation failed",
      });
    }
  }

  async telegramAuth(dto: TelegramAuthDto) {
    try {
      const { userId } = await firstValueFrom(
        this.telegramService.ResolveUser({
          id: dto.id,
          firstName: dto.firstName,
          lastName: dto.lastName,
          username: dto.username,
          photoUrl: dto.photoUrl,
          authDate: dto.authDate,
          hash: dto.hash,
        }),
      );

      const user = await this.repo.findById(userId);
      if (!user)
        throw new RpcException({
          code: status.NOT_FOUND,
          message: "User not found",
        });

      let contextUser: any = null;
      if (user.scope === ScopeType.SYSTEM) contextUser = user.systemUser;
      else if (user.scope === ScopeType.CAMPAIGN)
        contextUser = user.campaignUser;
      else if (user.scope === ScopeType.TEAM) contextUser = user.teamUser;

      this.loginSuccessCounter.labels("telegram").inc();
      return this.issueTokens(this.mapUserToPayload(user, contextUser));
    } catch (e) {
      if (e instanceof RpcException) throw e;
      this.loginErrorCounter.labels("telegram").inc();
      throw new RpcException({
        code: status.INTERNAL,
        message: `Telegram auth error: ${e}`,
      });
    }
  }

  async googleAuth(dto: GoogleAuthDto) {
    // 1. VERIFY id_token (signature + audience) locally via google-auth-library
    let googleId: string;
    let email: string;
    let name: string;
    try {
      const ticket = await this.googleOAuth2Client.verifyIdToken({
        idToken: dto.idToken,
        audience: this.googleClientId,
      });
      const payload = ticket.getPayload();
      if (!payload) {
        throw new RpcException({
          code: status.UNAUTHENTICATED,
          message: "Invalid Google token",
        });
      }

      if (payload.email_verified !== true) {
        throw new RpcException({
          code: status.UNAUTHENTICATED,
          message: "Google email is not verified",
        });
      }
      googleId = payload.sub; // stable identifier, never changes
      email = payload.email ?? "";
      name = payload.name ?? "";
    } catch (e) {
      if (e instanceof RpcException) throw e;
      this.loginErrorCounter.labels("google").inc();
      // Generic response — do not leak whether expired vs bad signature
      throw new RpcException({
        code: status.UNAUTHENTICATED,
        message: "Invalid Google token",
      });
    }

    try {
      if (!email) {
        throw new RpcException({
          code: status.INVALID_ARGUMENT,
          message: "Google account has no email",
        });
      }

      // 3. FIND OR CREATE
      let user = await this.repo.findByGoogleId(googleId);

      if (!user) {
        const existingByEmail = await this.repo.findByEmail(email);
        if (existingByEmail) {
          await this.repo.linkGoogleId(existingByEmail.id, googleId);
          user = existingByEmail;
        }
      }

      if (!user) {
        const base = name.replace(/[^a-zA-Z0-9_]/g, "_") || email.split("@")[0];
        let username = base;
        let attempt = 0;
        while ((await this.repo.findByUsername(username)) !== null) {
          attempt++;
          username = `${base}_${attempt}`;
        }

        const profile = await this.repo.createGoogleProfile({
          email,
          username,
          googleId,
          scope: ScopeType.CAMPAIGN,
        });

        try {
          const tempPayload: UserPayload = {
            id: profile.id,
            email,
            username,
            scope: ScopeType.CAMPAIGN,
            access: this.fullOrganizationAccess(),
          };
          const { accessToken } = await this.issueTokens(tempPayload);
          const metadata = new Metadata();
          metadata.add("Authorization", `Bearer ${accessToken}`);

          await firstValueFrom(
            this.campaignService.create(
              {
                name: `${profile.username}'s Campaign`,
                ownerId: profile.id,
              },
              metadata,
            ),
          );
        } catch (campaignErr) {
          // Rollback orphan profile if Campaign.create failed
          await this.repo.deleteUser(profile.id);
          throw campaignErr;
        }

        user = await this.repo.findById(profile.id);
      }

      if (!user) {
        throw new RpcException({
          code: status.NOT_FOUND,
          message: "User not found",
        });
      }

      // 4. CONTEXT USER — reload unconditionally to pick up googleId after linkGoogleId
      const dbUser = await this.repo.findById(user.id);
      if (!dbUser) {
        throw new RpcException({
          code: status.NOT_FOUND,
          message: "User not found",
        });
      }

      let contextUser: any = null;
      if (dbUser.scope === ScopeType.SYSTEM) contextUser = dbUser.systemUser;
      else if (dbUser.scope === ScopeType.CAMPAIGN)
        contextUser = dbUser.campaignUser;
      else if (dbUser.scope === ScopeType.TEAM) contextUser = dbUser.teamUser;

      // 5. ISSUE TOKENS
      this.loginSuccessCounter.labels("google").inc();
      return this.issueTokens(this.mapUserToPayload(dbUser, contextUser));
    } catch (e) {
      if (e instanceof RpcException) throw e;
      this.loginErrorCounter.labels("google").inc();
      throw new RpcException({
        code: status.INTERNAL,
        message: `Google auth error: ${e}`,
      });
    }
  }

  async linkTelegram(dto: TelegramAuthDto, userId: string) {
    try {
      await firstValueFrom(
        this.telegramService.LinkToUser({
          userId,
          tgId: dto.id,
          firstName: dto.firstName,
          lastName: dto.lastName,
          username: dto.username,
          photoUrl: dto.photoUrl,
          authDate: dto.authDate,
          hash: dto.hash,
        }),
      );

      const user = await this.repo.findById(userId);
      if (!user)
        throw new RpcException({
          code: status.NOT_FOUND,
          message: "User not found",
        });

      let contextUser: any = null;
      if (user.scope === ScopeType.SYSTEM) contextUser = user.systemUser;
      else if (user.scope === ScopeType.CAMPAIGN)
        contextUser = user.campaignUser;
      else if (user.scope === ScopeType.TEAM) contextUser = user.teamUser;

      return this.issueTokens(this.mapUserToPayload(user, contextUser));
    } catch (e) {
      if (e instanceof RpcException) throw e;
      throw new RpcException({
        code: status.INTERNAL,
        message: `Link Telegram error: ${e}`,
      });
    }
  }

  async linkEmail(email: string, userId: string) {
    const existing = await this.repo.findByEmail(email);
    if (existing && existing.id !== userId) {
      throw new RpcException({
        code: status.ALREADY_EXISTS,
        message: "Email already in use",
      });
    }

    await this.repo.updateCreds(userId, { email });

    const user = await this.repo.findById(userId);
    if (!user)
      throw new RpcException({
        code: status.NOT_FOUND,
        message: "User not found",
      });

    let contextUser: any = null;
    if (user.scope === ScopeType.SYSTEM) contextUser = user.systemUser;
    else if (user.scope === ScopeType.CAMPAIGN) contextUser = user.campaignUser;
    else if (user.scope === ScopeType.TEAM) contextUser = user.teamUser;

    return this.issueTokens(this.mapUserToPayload(user, contextUser));
  }

  async linkGoogle(dto: LinkGoogleDto, userId: string) {
    // 1. VERIFY id_token (signature + audience) → extract stable sub as googleId
    let googleId: string;
    try {
      const ticket = await this.googleOAuth2Client.verifyIdToken({
        idToken: dto.idToken,
        audience: this.googleClientId,
      });
      const payload = ticket.getPayload();
      if (!payload?.sub) {
        throw new RpcException({
          code: status.UNAUTHENTICATED,
          message: "Invalid Google token",
        });
      }
      googleId = payload.sub;
    } catch (e) {
      if (e instanceof RpcException) throw e;
      throw new RpcException({
        code: status.UNAUTHENTICATED,
        message: "Invalid Google token",
      });
    }

    // 2. LOAD current user
    let user = await this.repo.findById(userId);
    if (!user)
      throw new RpcException({
        code: status.NOT_FOUND,
        message: "User not found",
      });

    // 3. Already linked on this account → reject double-link
    if (user.googleId !== null)
      throw new RpcException({
        code: status.ALREADY_EXISTS,
        message: "Google account already linked",
      });

    // 4. Conflict: sub already linked to another user
    const existing = await this.repo.findByGoogleId(googleId);
    if (existing && existing.id !== userId)
      throw new RpcException({
        code: status.ALREADY_EXISTS,
        message: "Google account linked to another user",
      });

    // 5. LINK
    try {
      await this.repo.linkGoogleId(userId, googleId);
    } catch (e: any) {
      // Race: concurrent link → unique constraint violation (P2002)
      if (e?.code === "P2002")
        throw new RpcException({
          code: status.ALREADY_EXISTS,
          message: "Google account linked to another user",
        });
      throw e;
    }

    // 6. RELOAD unconditionally to pick up googleId
    user = await this.repo.findById(userId);
    if (!user)
      throw new RpcException({
        code: status.NOT_FOUND,
        message: "User not found",
      });

    let contextUser: any = null;
    if (user.scope === ScopeType.SYSTEM) contextUser = user.systemUser;
    else if (user.scope === ScopeType.CAMPAIGN) contextUser = user.campaignUser;
    else if (user.scope === ScopeType.TEAM) contextUser = user.teamUser;

    return this.issueTokens(this.mapUserToPayload(user, contextUser));
  }

  async unlinkGoogle(userId: string) {
    let user = await this.repo.findById(userId);
    if (!user)
      throw new RpcException({
        code: status.NOT_FOUND,
        message: "User not found",
      });

    if (user.googleId === null)
      throw new RpcException({
        code: status.FAILED_PRECONDITION,
        message: "No Google account linked",
      });

    if (!user.passwordHash)
      throw new RpcException({
        code: status.FAILED_PRECONDITION,
        message: "Set a password first to avoid account lockout",
      });

    await this.repo.unlinkGoogleId(userId);

    user = await this.repo.findById(userId);
    if (!user)
      throw new RpcException({
        code: status.NOT_FOUND,
        message: "User not found",
      });

    let contextUser: any = null;
    if (user.scope === ScopeType.SYSTEM) contextUser = user.systemUser;
    else if (user.scope === ScopeType.CAMPAIGN) contextUser = user.campaignUser;
    else if (user.scope === ScopeType.TEAM) contextUser = user.teamUser;

    return this.issueTokens(this.mapUserToPayload(user, contextUser));
  }

  async setPassword(dto: SetPasswordDto, userId: string) {
    const current = await this.repo.findById(userId);
    if (!current)
      throw new RpcException({
        code: status.NOT_FOUND,
        message: "User not found",
      });

    if (current.passwordHash) {
      if (!dto.currentPassword)
        throw new RpcException({
          code: status.INVALID_ARGUMENT,
          message: "Current password required",
        });

      const valid = await bcrypt.compare(
        dto.currentPassword,
        current.passwordHash,
      );
      if (!valid)
        throw new RpcException({
          code: status.UNAUTHENTICATED,
          message: "Invalid current password",
        });
    }

    const newHash = await bcrypt.hash(dto.newPassword, 10);
    await this.repo.updateCreds(userId, { passwordHash: newHash });

    const user = await this.repo.findById(userId);
    if (!user)
      throw new RpcException({
        code: status.NOT_FOUND,
        message: "User not found",
      });

    let contextUser: any = null;
    if (user.scope === ScopeType.SYSTEM) contextUser = user.systemUser;
    else if (user.scope === ScopeType.CAMPAIGN) contextUser = user.campaignUser;
    else if (user.scope === ScopeType.TEAM) contextUser = user.teamUser;

    return this.issueTokens(this.mapUserToPayload(user, contextUser));
  }

  private async sendConfirmationEmail(email: string, userId: string) {
    const token = crypto.randomBytes(32).toString("hex");
    const exp = Math.floor(Date.now() / 1000) + 3600;
    await this.store.saveOneTime(token, userId, exp);

    const confirmLink = `${process.env.FRONTEND_URL}/confirm-email?token=${token}`;
    await this.mailerService.sendMail({
      to: email,
      subject: "Email confirm",
      html: `<p>Click <a href="${confirmLink}">here</a> to confirm email.</p>`,
    });
  }

  private mapUserToPayload(profile: any, contextUser: any): UserPayload {
    return {
      id: profile.id,
      email: profile.email ?? null,
      username: profile.username,
      scope: profile.scope,
      contextId:
        contextUser?.campaignId ||
        contextUser?.teamId ||
        contextUser?.contextId ||
        undefined,
      // Always the actual campaign id, unlike contextId (which is the team id
      // for TEAM scope) — resource scope filters need the real campaign to
      // resolve Organization-level access correctly for team members.
      campaignId:
        contextUser?.campaignId || contextUser?.team?.campaignId || undefined,
      tgId: profile.tgId ? String(profile.tgId) : null,
      googleId: profile.googleId ?? null,
      hasPassword: !!profile.passwordHash,
      access: this.buildAccessProfile(profile.scope, contextUser),
    };
  }

  // Builds the JWT access profile.
  // SYSTEM/CAMPAIGN scopes get full Organization access on every resource (the role's levels are ignored).
  // TEAM scope uses the role's actual RoleAccessProfile; if there is none, fail-safe defaults apply.
  private buildAccessProfile(
    scope: ScopeType,
    contextUser: any,
  ): UserPayload["access"] {
    if (scope === ScopeType.SYSTEM || scope === ScopeType.CAMPAIGN) {
      return this.fullOrganizationAccess();
    }

    const profile = contextUser?.role?.accessProfile;
    if (!profile) {
      const roleId = contextUser?.role?.id ?? contextUser?.roleId ?? "unknown";
      this.logger.warn(
        `Role ${roleId} has no accessProfile, applying None defaults`,
      );
      return {
        pwaAccess: ResourceAccessLevel.None,
        pushesAccess: ResourceAccessLevel.None,
        domainsAccess: ResourceAccessLevel.None,
        usersAccess: ResourceAccessLevel.None,
        tokensAccess: ResourceAccessLevel.None,
        billingAccess: ResourceAccessLevel.None,
        templatesAccess: ResourceAccessLevel.None,
      };
    }

    return {
      pwaAccess: profile.pwaAccess as ResourceAccessLevel,
      pushesAccess: profile.pushesAccess as ResourceAccessLevel,
      domainsAccess: profile.domainsAccess as ResourceAccessLevel,
      usersAccess: profile.usersAccess as ResourceAccessLevel,
      tokensAccess: profile.tokensAccess as ResourceAccessLevel,
      billingAccess: profile.billingAccess as ResourceAccessLevel,
      templatesAccess: (profile.templatesAccess ??
        ResourceAccessLevel.None) as ResourceAccessLevel,
    };
  }

  private fullOrganizationAccess(): UserPayload["access"] {
    return {
      pwaAccess: ResourceAccessLevel.Organization,
      pushesAccess: ResourceAccessLevel.Organization,
      domainsAccess: ResourceAccessLevel.Organization,
      usersAccess: ResourceAccessLevel.Organization,
      tokensAccess: ResourceAccessLevel.Organization,
      billingAccess: ResourceAccessLevel.Organization,
      templatesAccess: ResourceAccessLevel.Organization,
    };
  }

  async getMe(userId: string): Promise<UserPayload> {
    const user = await this.repo.findById(userId);
    if (!user)
      throw new RpcException({
        code: status.NOT_FOUND,
        message: "User not found",
      });
    let contextUser: any = null;
    if (user.scope === ScopeType.SYSTEM) contextUser = user.systemUser;
    else if (user.scope === ScopeType.CAMPAIGN) contextUser = user.campaignUser;
    else if (user.scope === ScopeType.TEAM) contextUser = user.teamUser;
    return this.mapUserToPayload(user, contextUser);
  }

  async deleteUser(userId: string): Promise<void> {
    const user = await this.repo.findById(userId);
    if (!user) return;
    await this.repo.deleteUser(userId);
  }
}
