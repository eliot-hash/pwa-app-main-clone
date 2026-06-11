import { Inject, Injectable, OnModuleInit } from '@nestjs/common'
import {
  exportJWK,
  generateKeyPair,
  importJWK,
  importPKCS8,
  importSPKI,
  jwtVerify,
  SignJWT,
} from 'jose'
import { ClientGrpc, RpcException } from '@nestjs/microservices'
import { Metadata, status } from '@grpc/grpc-js'
import * as bcrypt from 'bcryptjs'
import * as crypto from 'crypto'
import { MailerService } from '@nestjs-modules/mailer'
import { Counter } from 'prom-client'
import { InjectMetric } from '@willsoto/nestjs-prometheus'
import { firstValueFrom, Observable } from 'rxjs'

import { RefreshStore } from '../../../pwa-shared/src/modules/auth/common/refresh.store'
import { AuthRepository } from './auth.repository'
import {
  RestorePasswordDto,
  SignInDto,
  SignUpDto,
} from '../../../pwa-shared/src'
import { ResourceAccessLevel } from '../../../pwa-shared/src/types/org/roles/enums/resource-access-level.enum'
import { TelegramAuthDto } from '../../../pwa-shared/src/types/auth/dto/telegram-auth.dto'
import { ScopeType } from '../../../pwa-shared/src/types/org/roles/enums/scope.enum'
import { JwtVerifierService } from '../../../pwa-shared/src/modules/auth/jwt-verifier.service'
import { UserPayload } from '../../../pwa-shared/src/types/auth/dto/user-payload.dto'
import { SignUpOrgDto } from '../../../pwa-shared/src/types/auth/dto/sing-up-org.dto'

interface TelegramGrpcService {
  ResolveUser(data: any, metadata?: Metadata): Observable<{ userId: string }>
  LinkToUser(
    data: any,
    metadata?: Metadata,
  ): Observable<{ success: boolean; message: string }>
}

interface CampaignGrpcService {
  create(
    data: { name: string; ownerId: string; description?: string },
    metadata?: any,
  ): Observable<any>
}

@Injectable()
export class AuthCoreService implements OnModuleInit {
  private privateKey!: CryptoKey
  private publicJwk!: any
  private kid!: string
  private campaignService!: CampaignGrpcService
  private telegramService!: TelegramGrpcService

  constructor(
    @InjectMetric('auth_login_success_total')
    public loginSuccessCounter: Counter,
    @InjectMetric('auth_login_errors_total') public loginErrorCounter: Counter,
    private readonly store: RefreshStore,
    private readonly repo: AuthRepository,
    private readonly mailerService: MailerService,
    private readonly jwt: JwtVerifierService,
    @Inject('CAMPAIGN_PACKAGE') private campaignClient: ClientGrpc,
    @Inject('TELEGRAM_PACKAGE') private telegramClient: ClientGrpc,
  ) {}

  async onModuleInit() {
    this.campaignService =
      this.campaignClient.getService<CampaignGrpcService>('CampaignService')
    this.telegramService =
      this.telegramClient.getService<TelegramGrpcService>('TelegramService')

    try {
      const privatePem = process.env.AUTH_PRIVATE_KEY_PEM
      const publicPem = process.env.AUTH_PUBLIC_KEY_PEM

      if (privatePem && publicPem) {
        this.privateKey = await importPKCS8(privatePem, 'RS256')
        const publicKey = await importSPKI(publicPem, 'RS256')
        this.publicJwk = await exportJWK(publicKey)
      } else {
        const { privateKey, publicKey } = await generateKeyPair('RS256')
        this.privateKey = privateKey
        this.publicJwk = await exportJWK(publicKey)
      }

      this.kid = process.env.AUTH_KEY_ID ?? 'dev-key'
      this.publicJwk.kid = this.kid
      this.publicJwk.use = 'sig'
      this.publicJwk.alg = 'RS256'
    } catch {
      throw new RpcException({
        code: status.INTERNAL,
        message: 'Failed to initialize keys',
      })
    }
  }

  getJwks() {
    return { keys: [this.publicJwk] }
  }

  async validateUser(input: SignInDto) {
    const { email, password } = input
    const user = await this.repo.findByEmail(email)

    if (
      !user ||
      !(await bcrypt.compare(password, user.passwordHash as string))
    ) {
      this.loginErrorCounter.labels('email').inc()
      throw new RpcException({
        code: status.UNAUTHENTICATED,
        message: 'Invalid credentials',
      })
    }

    this.loginSuccessCounter.labels('email').inc()

    let contextUser: any = null
    if (user.scope === ScopeType.SYSTEM) contextUser = user.systemUser
    else if (user.scope === ScopeType.CAMPAIGN) contextUser = user.campaignUser
    else if (user.scope === ScopeType.TEAM) contextUser = user.teamUser

    return this.mapUserToPayload(user, contextUser)
  }

  async issueTokens(user: UserPayload) {
    try {
      const now = Math.floor(Date.now() / 1000)
      const ISS = process.env.AUTH_ISSUER ?? 'https://auth.local/'
      const AUD = process.env.AUTH_AUDIENCE ?? 'api'

      const accessTtl = Number(process.env.AUTH_ACCESS_TTL ?? 900)
      const refreshTtl = Number(process.env.AUTH_REFRESH_TTL ?? 604800)

      const accessToken = await new SignJWT({
        sub: user.id,
        email: user.email,
        username: user.username,
        scope: user.scope,
        contextId: user.contextId,
        access: user.access,
      })
        .setProtectedHeader({ alg: 'RS256', kid: this.kid, typ: 'JWT' })
        .setIssuedAt(now)
        .setIssuer(ISS)
        .setAudience(AUD)
        .setExpirationTime(now + accessTtl)
        .setJti(crypto.randomUUID())
        .sign(this.privateKey)

      const refreshToken = await new SignJWT({ sub: user.id, typ: 'refresh' })
        .setProtectedHeader({ alg: 'RS256', kid: this.kid, typ: 'JWT' })
        .setIssuedAt(now)
        .setIssuer(ISS)
        .setAudience('refresh')
        .setExpirationTime(now + refreshTtl)
        .sign(this.privateKey)

      await this.store.save(user.id, refreshToken, now + refreshTtl)

      return {
        accessToken,
        refreshToken,
        expiresIn: accessTtl,
        user,
      }
    } catch {
      throw new RpcException({
        code: status.INTERNAL,
        message: 'Failed to issue tokens',
      })
    }
  }

  async refreshByToken(refreshToken: string) {
    if (!refreshToken) {
      throw new RpcException({
        code: status.UNAUTHENTICATED,
        message: 'No refresh token provided',
      })
    }
    try {
      const pub = await importJWK(this.publicJwk, 'RS256')
      const { payload } = await jwtVerify(refreshToken, pub, {
        audience: 'refresh',
        issuer: process.env.AUTH_ISSUER ?? 'https://auth.local/',
      })

      const ok = await this.store.check(String(payload.sub), refreshToken)
      if (!ok) {
        throw new RpcException({
          code: status.UNAUTHENTICATED,
          message: 'Refresh token invalid or expired',
        })
      }

      const dbUser = await this.repo.findById(payload.sub!)
      if (!dbUser) {
        throw new RpcException({
          code: status.PERMISSION_DENIED,
          message: 'User not found',
        })
      }

      let contextUser: any = null
      if (dbUser.scope === ScopeType.SYSTEM) contextUser = dbUser.systemUser
      else if (dbUser.scope === ScopeType.CAMPAIGN)
        contextUser = dbUser.campaignUser
      else if (dbUser.scope === ScopeType.TEAM) contextUser = dbUser.teamUser

      return this.issueTokens(this.mapUserToPayload(dbUser, contextUser))
    } catch (err: any) {
      if (err instanceof RpcException) throw err
      if (
        err?.code === 'ERR_JWS_SIGNATURE_VERIFICATION_FAILED' ||
        err?.code === 'ERR_JWT_EXPIRED'
      ) {
        throw new RpcException({
          code: status.UNAUTHENTICATED,
          message: 'Invalid or expired refresh token',
        })
      }
      throw new RpcException({
        code: status.UNKNOWN,
        message: 'Token verification failed',
      })
    }
  }

  async orgSignUp(dto: SignUpOrgDto) {
    const { email, username, password, scope } = dto

    const [emailRes, usernameRes] = await Promise.all([
      this.repo.findByEmail(email),
      this.repo.findByUsername(username),
    ])

    if (emailRes)
      throw new RpcException({
        code: status.ALREADY_EXISTS,
        message: 'Email exists',
      })
    if (usernameRes)
      throw new RpcException({
        code: status.ALREADY_EXISTS,
        message: 'Username taken',
      })

    const hash = await bcrypt.hash(password, 10)

    try {
      const profile = await this.repo.createBaseProfile({
        email,
        username: username ?? email.split('@')[0],
        passwordHash: hash,
        scope,
      })
      return {
        user: profile,
      }
    } catch (e) {
      throw new RpcException({
        code: status.INTERNAL,
        message: `Org Registration failed: ${(e as any).message}`,
      })
    }
  }

  async signUp(dto: SignUpDto) {
    const { email, username, password } = dto
    const [emailRes, usernameRes] = await Promise.all([
      this.repo.findByEmail(email),
      this.repo.findByUsername(username),
    ])

    if (emailRes)
      throw new RpcException({
        code: status.ALREADY_EXISTS,
        message: 'Email exists',
      })
    if (usernameRes)
      throw new RpcException({
        code: status.ALREADY_EXISTS,
        message: 'Username taken',
      })

    const hash = await bcrypt.hash(password, 10)

    let profileId: string | null = null;
    try {
      const profile = await this.repo.createBaseProfile({
        email,
        username: username ?? email.split('@')[0],
        passwordHash: hash,
        scope: ScopeType.CAMPAIGN,
      })
      profileId = profile.id;

      const tempPayload: UserPayload = {
        id: profile.id,
        email,
        username: profile.username,
        scope: ScopeType.CAMPAIGN,
        access: this.fullOrganizationAccess(),
      }

      const { accessToken } = await this.issueTokens(tempPayload)
      const metadata = new Metadata()
      metadata.add('Authorization', `Bearer ${accessToken}`)

      const campaignResponse = await firstValueFrom(
        this.campaignService.create(
          {
            name: `${username}'s Campaign`,
            ownerId: profile.id,
          },
          metadata,
        ),
      )
      tempPayload.contextId = campaignResponse.id
      campaignResponse.campaignUser = tempPayload
      await this.sendConfirmationEmail(email, profile.id)
      return this.issueTokens(
        this.mapUserToPayload(profile, campaignResponse.campaignUser),
      )
    } catch (e) {
      console.error(e)
      if (profileId) {
        try {
          await this.repo.deleteUser(profileId);
        } catch (rollbackErr) {
          console.error('Failed to rollback user profile:', rollbackErr);
        }
      }
      throw new RpcException({
        code: status.INTERNAL,
        message: `Registration failed: ${(e as any).message}`,
      })
    }
  }

  async singOut(id?: string, accessToken?: string) {
    if (!id)
      throw new RpcException({
        code: status.INVALID_ARGUMENT,
        message: 'Invalid user id',
      })
    await this.store.revoke(id)
    if (accessToken) {
      try {
        const pub = await importJWK(this.publicJwk, 'RS256')
        const { payload } = await jwtVerify(accessToken, pub, {
          issuer: process.env.AUTH_ISSUER ?? 'https://auth.local/',
          audience: process.env.AUTH_AUDIENCE ?? 'api',
        })
        if (payload.jti && payload.exp) {
          await this.store.blacklistToken(payload.jti, payload.exp)
        }
      } catch {
        // token already expired — no need to blacklist
      }
    }
  }

  async updateCreds(dto: {
    userId: string
    email?: string
    password?: string
    username?: string
  }) {
    const user = await this.repo.findById(dto.userId)
    if (!user)
      throw new RpcException({
        code: status.NOT_FOUND,
        message: 'User not found',
      })

    const updateData: { email?: string; passwordHash?: string; username?: string } = {}

    if (dto.username) {
      const existing = await this.repo.findByUsername(dto.username)
      if (existing && existing.id !== dto.userId) {
        throw new RpcException({
          code: status.ALREADY_EXISTS,
          message: 'Username already in use',
        })
      }
      updateData.username = dto.username
    }

    if (dto.email) {
      const existing = await this.repo.findByEmail(dto.email)
      if (existing && existing.id !== dto.userId) {
        throw new RpcException({
          code: status.ALREADY_EXISTS,
          message: 'Email already in use',
        })
      }
      updateData.email = dto.email
    }

    if (dto.password) {
      updateData.passwordHash = await bcrypt.hash(dto.password, 10)
    }

    if (Object.keys(updateData).length === 0) {
      throw new RpcException({
        code: status.INVALID_ARGUMENT,
        message: 'No fields to update',
      })
    }

    const updated = await this.repo.updateCreds(dto.userId, updateData)
    return { userId: updated.id, email: updated.email ?? '', username: updated.username ?? '' }
  }

  async restorePassword(input: RestorePasswordDto) {
    const { email, newPassword, token } = input
    const user = await this.repo.findByEmail(email)
    if (!user)
      throw new RpcException({
        code: status.NOT_FOUND,
        message: 'User not found',
      })

    const storedUserId = await this.store.checkAndGetOneTime(token)
    if (storedUserId !== user.id)
      throw new RpcException({
        code: status.UNAUTHENTICATED,
        message: 'Invalid token',
      })

    const hash = await bcrypt.hash(newPassword, 10)
    await this.repo.updatePassword(user.id, hash)
    await this.store.revoke(user.id)

    let contextUser: any = null
    if (user.scope === ScopeType.SYSTEM) contextUser = user.systemUser
    else if (user.scope === ScopeType.CAMPAIGN) contextUser = user.campaignUser
    else if (user.scope === ScopeType.TEAM) contextUser = user.teamUser

    return this.issueTokens(this.mapUserToPayload(user, contextUser))
  }

  async requestPasswordReset(email: string) {
    const user = await this.repo.findByEmail(email)
    if (!user || !user.email)
      throw new RpcException({
        code: status.NOT_FOUND,
        message: 'User not found',
      })

    const token = crypto.randomBytes(32).toString('hex')
    const exp = Math.floor(Date.now() / 1000) + 3600
    await this.store.saveOneTime(token, user.id, exp)

    const resetLink = `${process.env.FRONTEND_URL}/reset-password?token=${token}&email=${user.email}`
    await this.mailerService.sendMail({
      to: user.email,
      subject: 'Password Reset',
      html: `<p>Click <a href="${resetLink}">here</a> to reset password.</p>`,
    })
    return { message: token }
  }

  async confirmEmail(token: string) {
    const userId = await this.store.checkAndGetOneTime(token)
    if (!userId)
      throw new RpcException({
        code: status.NOT_FOUND,
        message: 'Invalid token',
      })

    const user = await this.repo.findById(userId)
    if (!user)
      throw new RpcException({
        code: status.NOT_FOUND,
        message: 'User not found',
      })

    const updated = await this.repo.markEmailConfirmed(user.id)

    const refreshedUser = await this.repo.findById(updated.id)

    let contextUser: any = null
    if (refreshedUser) {
      if (refreshedUser.scope === ScopeType.SYSTEM)
        contextUser = refreshedUser.systemUser
      else if (refreshedUser.scope === ScopeType.CAMPAIGN)
        contextUser = refreshedUser.campaignUser
      else if (refreshedUser.scope === ScopeType.TEAM)
        contextUser = refreshedUser.teamUser
    } else {
      throw new RpcException({
        code: status.NOT_FOUND,
        message: 'User not found',
      })
    }

    return this.issueTokens(this.mapUserToPayload(refreshedUser, contextUser))
  }

  async validateToken(token: string) {
    if (!token)
      throw new RpcException({
        code: status.UNAUTHENTICATED,
        message: 'Missing token',
      })

    try {
      const payload = await this.jwt.verify(token)
      const sub = String(payload.sub ?? '')

      if (!sub) {
        await this.store.revoke(String(sub))
        throw new RpcException({
          code: status.UNAUTHENTICATED,
          message: 'Invalid token',
        })
      }

      if (payload.jti) {
        const blacklisted = await this.store.isBlacklisted(String(payload.jti))
        if (blacklisted) {
          throw new RpcException({
            code: status.UNAUTHENTICATED,
            message: 'Token has been revoked',
          })
        }
      }

      const user = await this.repo.findById(sub)
      if (!user)
        throw new RpcException({
          code: status.PERMISSION_DENIED,
          message: 'User not found',
        })

      let contextUser: any = null
      if (user.scope === ScopeType.SYSTEM) contextUser = user.systemUser
      else if (user.scope === ScopeType.CAMPAIGN)
        contextUser = user.campaignUser
      else if (user.scope === ScopeType.TEAM) contextUser = user.teamUser

      return this.mapUserToPayload(user, contextUser)
    } catch (e) {
      if (e instanceof RpcException) throw e
      throw new RpcException({
        code: status.UNAUTHENTICATED,
        message: 'Token validation failed',
      })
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
      )

      const user = await this.repo.findById(userId)
      if (!user)
        throw new RpcException({
          code: status.NOT_FOUND,
          message: 'User not found',
        })

      let contextUser: any = null
      if (user.scope === ScopeType.SYSTEM) contextUser = user.systemUser
      else if (user.scope === ScopeType.CAMPAIGN)
        contextUser = user.campaignUser
      else if (user.scope === ScopeType.TEAM) contextUser = user.teamUser

      this.loginSuccessCounter.labels('telegram').inc()
      return this.issueTokens(this.mapUserToPayload(user, contextUser))
    } catch (e) {
      if (e instanceof RpcException) throw e
      this.loginErrorCounter.labels('telegram').inc()
      throw new RpcException({
        code: status.INTERNAL,
        message: `Telegram auth error: ${e}`,
      })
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
      )

      const user = await this.repo.findById(userId)
      if (!user)
        throw new RpcException({
          code: status.NOT_FOUND,
          message: 'User not found',
        })

      let contextUser: any = null
      if (user.scope === ScopeType.SYSTEM) contextUser = user.systemUser
      else if (user.scope === ScopeType.CAMPAIGN)
        contextUser = user.campaignUser
      else if (user.scope === ScopeType.TEAM) contextUser = user.teamUser

      return this.issueTokens(this.mapUserToPayload(user, contextUser))
    } catch (e) {
      if (e instanceof RpcException) throw e
      throw new RpcException({
        code: status.INTERNAL,
        message: `Link Telegram error: ${e}`,
      })
    }
  }

  async linkEmail(email: string, userId: string) {
    const existing = await this.repo.findByEmail(email)
    if (existing && existing.id !== userId) {
      throw new RpcException({
        code: status.ALREADY_EXISTS,
        message: 'Email already in use',
      })
    }

    await this.repo.updateCreds(userId, { email })

    const user = await this.repo.findById(userId)
    if (!user)
      throw new RpcException({
        code: status.NOT_FOUND,
        message: 'User not found',
      })

    let contextUser: any = null
    if (user.scope === ScopeType.SYSTEM) contextUser = user.systemUser
    else if (user.scope === ScopeType.CAMPAIGN) contextUser = user.campaignUser
    else if (user.scope === ScopeType.TEAM) contextUser = user.teamUser

    return this.issueTokens(this.mapUserToPayload(user, contextUser))
  }

  private async sendConfirmationEmail(email: string, userId: string) {
    const token = crypto.randomBytes(32).toString('hex')
    const exp = Math.floor(Date.now() / 1000) + 3600
    await this.store.saveOneTime(token, userId, exp)

    const confirmLink = `${process.env.FRONTEND_URL}/confirm-email?token=${token}`
    await this.mailerService.sendMail({
      to: email,
      subject: 'Email confirm',
      html: `<p>Click <a href="${confirmLink}">here</a> to confirm email.</p>`,
    })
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
      tgId: profile.tgId ? String(profile.tgId) : null,
      hasPassword: !!profile.passwordHash,
      access: this.buildAccessProfile(profile.scope, contextUser),
    }
  }

  // Будує access-профіль для JWT за алгоритмом розділу 7.1 блупринта.
  // SYSTEM/CAMPAIGN — повний Organization по всіх ресурсах (рівні з ролі ігноруються, п.2.4).
  // TEAM — реальний RoleAccessProfile з ролі; якщо профілю немає — fail-safe дефолти.
  private buildAccessProfile(
    scope: ScopeType,
    contextUser: any,
  ): UserPayload['access'] {
    if (scope === ScopeType.SYSTEM || scope === ScopeType.CAMPAIGN) {
      return this.fullOrganizationAccess()
    }

    const profile = contextUser?.role?.accessProfile
    if (!profile) {
      // Fail-safe: роль без RoleAccessProfile НЕ повинна давати неявний доступ.
      // billing = Team (мінімально допустимий рівень — None для Billing не існує, п.2.1).
      const roleId = contextUser?.role?.id ?? contextUser?.roleId ?? 'unknown'
      console.warn(
        `Role ${roleId} has no accessProfile, applying None defaults`,
      )
      return {
        pwaAccess: ResourceAccessLevel.None,
        pushesAccess: ResourceAccessLevel.None,
        domainsAccess: ResourceAccessLevel.None,
        usersAccess: ResourceAccessLevel.None,
        statisticsAccess: ResourceAccessLevel.None,
        tokensAccess: ResourceAccessLevel.None,
        billingAccess: ResourceAccessLevel.Team,
      }
    }

    return {
      pwaAccess: profile.pwaAccess as ResourceAccessLevel,
      pushesAccess: profile.pushesAccess as ResourceAccessLevel,
      domainsAccess: profile.domainsAccess as ResourceAccessLevel,
      usersAccess: profile.usersAccess as ResourceAccessLevel,
      statisticsAccess: profile.statisticsAccess as ResourceAccessLevel,
      tokensAccess: profile.tokensAccess as ResourceAccessLevel,
      billingAccess: profile.billingAccess as ResourceAccessLevel,
    }
  }

  private fullOrganizationAccess(): UserPayload['access'] {
    return {
      pwaAccess: ResourceAccessLevel.Organization,
      pushesAccess: ResourceAccessLevel.Organization,
      domainsAccess: ResourceAccessLevel.Organization,
      usersAccess: ResourceAccessLevel.Organization,
      statisticsAccess: ResourceAccessLevel.Organization,
      tokensAccess: ResourceAccessLevel.Organization,
      billingAccess: ResourceAccessLevel.Organization,
    }
  }

  async getMe(userId: string): Promise<UserPayload> {
    const user = await this.repo.findById(userId)
    if (!user)
      throw new RpcException({
        code: status.NOT_FOUND,
        message: 'User not found',
      })
    let contextUser: any = null
    if (user.scope === ScopeType.SYSTEM) contextUser = user.systemUser
    else if (user.scope === ScopeType.CAMPAIGN) contextUser = user.campaignUser
    else if (user.scope === ScopeType.TEAM) contextUser = user.teamUser
    return this.mapUserToPayload(user, contextUser)
  }

  async deleteUser(userId: string): Promise<void> {
    const user = await this.repo.findById(userId)
    if (!user) return
    await this.repo.deleteUser(userId)
  }
}
