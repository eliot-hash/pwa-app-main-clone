import { Test, TestingModule } from '@nestjs/testing'
import { RpcException } from '@nestjs/microservices'
import { status } from '@grpc/grpc-js'
import { AuthCoreService } from './auth.core.service'
import { RefreshStore } from '../../../pwa-shared/src/modules/auth/common/refresh.store'
import { AuthRepository } from './auth.repository'
import { MailerService } from '@nestjs-modules/mailer'
import { PrismaService } from '../../../pwa-prisma/src'
import * as bcrypt from 'bcryptjs'
import { jwtVerify, importJWK } from 'jose'
import * as crypto from 'crypto'
import { JwtVerifierService } from '../../../pwa-shared/src/modules/auth/jwt-verifier.service'
import { Counter } from 'prom-client'
import { of } from 'rxjs'
import { ScopeType } from '../../../pwa-shared/src/types/org/roles/enums/scope.enum'
import { AccessLevel } from '../../../pwa-shared/src'

class MailerServiceMock {
  sendMail = jest.fn().mockResolvedValue(undefined)
}

const mockCampaignResponse = {
  id: 'campaign-uuid-123',
  name: 'Test Campaign',
  ownerId: 'owner-uuid',
  campaignUser: {
    campaignId: 'campaign-uuid-123',
    role: {
      id: 1,
      name: 'Owner',
      accessProfile: {
        accessProfile: {
          globalRules: {
            statAccess: AccessLevel.View,
            finAccess: AccessLevel.Manage,
            logAccess: AccessLevel.View,
            usersAccess: AccessLevel.Manage,
            sharingAccess: AccessLevel.Manage,
          },
        },
      },
    },
  },
}

const mockCampaignGrpcService = {
  create: jest.fn().mockReturnValue(of(mockCampaignResponse)),
}

const mockCampaignClient = {
  getService: jest.fn().mockReturnValue(mockCampaignGrpcService),
}

const mockResolveUser = jest.fn()
const mockLinkToUser = jest.fn()

const mockTelegramGrpcService = {
  ResolveUser: mockResolveUser,
  LinkToUser: mockLinkToUser,
}

const mockTelegramClient = {
  getService: jest.fn().mockReturnValue(mockTelegramGrpcService),
}

describe('AuthCoreService', () => {
  let service: AuthCoreService
  let prisma: PrismaService
  let repo: AuthRepository
  let store: RefreshStore
  let mailer: MailerServiceMock

  const testEmail = 'rizoks29@gmail.com'
  const testPassword = 'Test1234!'
  const testUsername = 'integrationuser'
  const signUpEmail = 'newuser@gmail.com'
  const signUpUsername = 'newsignupuser'

  let userId: string
  let accessToken: string
  let refreshToken: string
  let resetToken: string

  const counterChild = { inc: jest.fn() }
  const counterMock = {
    inc: jest.fn(),
    labels: jest.fn(() => counterChild),
  } as unknown as Counter<string>

  beforeAll(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        AuthCoreService,
        AuthRepository,
        PrismaService,
        RefreshStore,
        JwtVerifierService,
        {
          provide: 'PROM_METRIC_AUTH_LOGIN_SUCCESS_TOTAL',
          useValue: counterMock,
        },
        {
          provide: 'PROM_METRIC_AUTH_LOGIN_ERRORS_TOTAL',
          useValue: counterMock,
        },
        { provide: MailerService, useClass: MailerServiceMock },
        { provide: 'CAMPAIGN_PACKAGE', useValue: mockCampaignClient },
        { provide: 'ROLE_PACKAGE', useValue: { getService: () => ({}) } },
        { provide: 'TELEGRAM_PACKAGE', useValue: mockTelegramClient },
      ],
    }).compile()

    service = module.get(AuthCoreService)
    prisma = module.get(PrismaService)
    repo = module.get(AuthRepository)
    store = module.get(RefreshStore)
    mailer = module.get(MailerService)

    const emailsToDelete = [testEmail, signUpEmail]

    await prisma.campaignUser.deleteMany({
      where: {
        OR: [
          { profile: { email: { in: emailsToDelete } } },
          { campaignId: 'campaign-uuid-123' },
        ],
      },
    })

    await prisma.role.deleteMany({
      where: {
        OR: [
          { name: 'Owner', campaignId: 'campaign-uuid-123' },
          { campaignId: 'campaign-uuid-123' },
        ],
      },
    })

    await prisma.roleAccess.deleteMany({
      where: { accessProfile: { name: 'Owner Profile' } },
    })

    await prisma.accessProfile.deleteMany({
      where: { name: 'Owner Profile' },
    })

    await prisma.campaign.deleteMany({
      where: { id: 'campaign-uuid-123' },
    })

    await prisma.userProfile.deleteMany({
      where: { email: { in: emailsToDelete } },
    })

    await prisma.campaign.create({
      data: {
        id: 'campaign-uuid-123',
        name: 'Test Campaign For Auth Spec',
      },
    })
    const accessProfile = await prisma.accessProfile.create({
      data: {
        name: 'Owner Profile',
        globalRules: {
          create: {
            statAccess: AccessLevel.View,
            finAccess: AccessLevel.Manage,
            logAccess: AccessLevel.View,
            usersAccess: AccessLevel.Manage,
            sharingAccess: AccessLevel.Manage,
          },
        },
      },
      include: { globalRules: true },
    })

    const role = await prisma.role.create({
      data: {
        name: 'Owner',
        scope: ScopeType.CAMPAIGN,
        campaignId: 'campaign-uuid-123',
        accessProfile: {
          create: { accessProfileId: accessProfile.id },
        },
      },
    })

    const hash = await bcrypt.hash(testPassword, 10)
    const user = await repo.createBaseProfile({
      email: testEmail,
      username: testUsername,
      passwordHash: hash,
      scope: ScopeType.CAMPAIGN,
    } as any)

    userId = user.id

    await prisma.campaignUser.create({
      data: {
        userProfileId: userId,
        campaignId: 'campaign-uuid-123',
        roleId: role.id,
      },
    })

    await store.onModuleInit()
    await service.onModuleInit()
  })

  afterAll(async () => {
    await prisma.campaignUser.deleteMany({
      where: { profile: { email: { in: [testEmail, signUpEmail] } } },
    })
    await prisma.userProfile.deleteMany({
      where: { email: { in: [testEmail, signUpEmail] } },
    })
    await prisma.$disconnect()
  })

  it('signUp (New User)', async () => {
    const res = await service.signUp({
      email: signUpEmail,
      password: testPassword,
      username: signUpUsername,
    } as any)

    expect(mockCampaignGrpcService.create).toHaveBeenCalled()

    expect((res as any).accessToken).toBeDefined()
    expect((res as any).refreshToken).toBeDefined()
    expect((res as any).user.email).toBe(signUpEmail)
    expect((res as any).user.scope).toBe(ScopeType.CAMPAIGN)
    expect((res as any).user.hasPassword).toBe(true)

    expect((res as any).user.access.finAccess).toBe('Manage')
    const dbUser = await repo.findByEmail(signUpEmail)
    expect(dbUser).toBeDefined()
  })

  it('validateUser (Existing User from beforeAll)', async () => {
    const payload = await service.validateUser({
      email: testEmail,
      password: testPassword,
    } as any)

    expect(payload.id).toBe(userId)
    expect(payload.email).toBe(testEmail)
    expect(payload.hasPassword).toBe(true)
    expect(payload.access.finAccess).toBe('Manage')

    const tokens = await service.issueTokens(payload)
    accessToken = tokens.accessToken
    refreshToken = tokens.refreshToken

    const ok = await store.check(userId, refreshToken)
    expect(ok).toBe(true)
  })

  it('accessToken structure', async () => {
    const jwks = service.getJwks()
    const [jwk] = jwks.keys
    const publicKey = await importJWK(jwk, 'RS256')

    const { payload } = await jwtVerify(accessToken, publicKey, {
      issuer: process.env.AUTH_ISSUER,
      audience: process.env.AUTH_AUDIENCE,
    })

    expect(payload.sub).toBe(userId)
    expect(payload.email).toBe(testEmail)
    expect(payload.scope).toBe(ScopeType.CAMPAIGN)
    expect((payload.access as any).finAccess).toBe('Manage')
  })

  it('refreshByToken', async () => {
    const res = await service.refreshByToken(refreshToken)
    expect((res as any).accessToken).toBeDefined()
    expect((res as any).refreshToken).toBeDefined()
  })

  it('requestPasswordReset', async () => {
    const res = await service.requestPasswordReset(testEmail)
    resetToken = (res as any).message
    expect(typeof resetToken).toBe('string')
    expect(mailer.sendMail).toHaveBeenCalled()
  })

  it('restorePassword', async () => {
    const res = await service.restorePassword({
      email: testEmail,
      newPassword: 'NewPassword123!',
      token: resetToken,
    } as any)
    expect((res as any).accessToken).toBeDefined()

    const updatedUser = await repo.findByEmail(testEmail)
    const ok = await bcrypt.compare(
      'NewPassword123!',
      updatedUser!.passwordHash!,
    )
    expect(ok).toBe(true)
  })

  it('confirmEmail', async () => {
    const confirmToken = 'confirm_' + Math.random().toString(36).slice(2, 18)
    const exp = Math.floor(Date.now() / 1000) + 3600
    await store.saveOneTime(confirmToken, userId, exp)

    const res = await service.confirmEmail(confirmToken)
    expect((res as any).accessToken).toBeDefined()
  })

  describe('telegramAuth', () => {
    const telegramId = 123456789
    const now = Math.floor(Date.now() / 1000)
    const tgTestUsername = 'tg_auth_spec_user'
    const tgTestEmail = `tg_${telegramId}@telegram.user`

    let tgUserId: string

    beforeAll(async () => {
      await prisma.userProfile.deleteMany({
        where: { username: tgTestUsername },
      })

      const user = await repo.createBaseProfile({
        email: tgTestEmail,
        username: tgTestUsername,
        passwordHash: 'dummy',
        scope: ScopeType.CAMPAIGN,
      } as any)
      tgUserId = user.id
    })

    afterAll(async () => {
      await prisma.userProfile.deleteMany({
        where: { username: tgTestUsername },
      })
    })

    beforeEach(() => {
      mockResolveUser.mockReset()
      mockLinkToUser.mockReset()
    })

    it('should return tokens when ResolveUser returns a known userId', async () => {
      mockResolveUser.mockReturnValue(of({ userId: tgUserId }))

      const res = await service.telegramAuth({
        id: telegramId,
        firstName: 'John',
        username: tgTestUsername,
        authDate: now,
        hash: 'any',
      } as any)

      expect((res as any).accessToken).toBeDefined()
      expect((res as any).refreshToken).toBeDefined()
      expect((res as any).user.email).toBe(tgTestEmail)
      expect((res as any).user.hasPassword).toBe(true)
      expect(mockResolveUser).toHaveBeenCalledTimes(1)
    })

    it('should return hasPassword=false for Telegram-only user (no passwordHash)', async () => {
      const tgOnlyUser = await repo.createBaseProfile({
        email: null,
        username: `tg_only_${telegramId}`,
        passwordHash: null,
        scope: ScopeType.CAMPAIGN,
      } as any)

      mockResolveUser.mockReturnValue(of({ userId: tgOnlyUser.id }))

      const res = await service.telegramAuth({
        id: telegramId,
        firstName: 'TgOnly',
        authDate: now,
        hash: 'any',
      } as any)

      expect((res as any).user.hasPassword).toBe(false)

      await prisma.userProfile.delete({ where: { id: tgOnlyUser.id } })
    })

    it('should throw NOT_FOUND when ResolveUser returns unknown userId', async () => {
      mockResolveUser.mockReturnValue(of({ userId: 'non-existent-uuid' }))

      await expect(
        service.telegramAuth({
          id: telegramId,
          authDate: now,
          hash: 'any',
        } as any),
      ).rejects.toEqual(
        new RpcException({
          code: status.NOT_FOUND,
          message: 'User not found',
        }),
      )
    })

    it('should throw INTERNAL when ResolveUser gRPC call fails', async () => {
      mockResolveUser.mockReturnValue(
        new (require('rxjs').throwError)(() => new Error('gRPC unavailable')),
      )

      await expect(
        service.telegramAuth({
          id: telegramId,
          authDate: now,
          hash: 'any',
        } as any),
      ).rejects.toBeInstanceOf(RpcException)
    })
  })

  describe('JWT blacklist on sign-out', () => {
    let signOutAccessToken: string
    let signOutUserId: string

    it('issues access token with jti claim', async () => {
      const payload = await service.validateUser({
        email: testEmail,
        password: 'NewPassword123!',
      } as any)

      signOutUserId = payload.id
      const tokens = await service.issueTokens(payload)
      signOutAccessToken = tokens.accessToken

      const jwks = service.getJwks()
      const [jwk] = jwks.keys
      const publicKey = await importJWK(jwk, 'RS256')
      const { payload: decoded } = await jwtVerify(signOutAccessToken, publicKey, {
        issuer: process.env.AUTH_ISSUER,
        audience: process.env.AUTH_AUDIENCE,
      })

      expect(decoded.jti).toBeDefined()
      expect(typeof decoded.jti).toBe('string')
    })

    it('access token jti is NOT blacklisted before sign-out', async () => {
      const jwks = service.getJwks()
      const [jwk] = jwks.keys
      const publicKey = await importJWK(jwk, 'RS256')
      const { payload } = await jwtVerify(signOutAccessToken, publicKey, {
        issuer: process.env.AUTH_ISSUER,
        audience: process.env.AUTH_AUDIENCE,
      })

      const blacklisted = await store.isBlacklisted(payload.jti!)
      expect(blacklisted).toBe(false)
    })

    it('singOut blacklists the access token jti in Redis', async () => {
      await service.singOut(signOutUserId, signOutAccessToken)

      const jwks = service.getJwks()
      const [jwk] = jwks.keys
      const publicKey = await importJWK(jwk, 'RS256')
      const { payload } = await jwtVerify(signOutAccessToken, publicKey, {
        issuer: process.env.AUTH_ISSUER,
        audience: process.env.AUTH_AUDIENCE,
      })

      const blacklisted = await store.isBlacklisted(payload.jti!)
      expect(blacklisted).toBe(true)
    })

    it('refresh token is revoked after sign-out', async () => {
      const ok = await store.check(signOutUserId, 'any-token')
      expect(ok).toBe(false)
    })

    it('singOut without accessToken still revokes refresh token', async () => {
      const payload = await service.validateUser({
        email: testEmail,
        password: 'NewPassword123!',
      } as any)
      const tokens = await service.issueTokens(payload)
      const ok = await store.check(payload.id, tokens.refreshToken)
      expect(ok).toBe(true)

      await service.singOut(payload.id)

      const okAfter = await store.check(payload.id, tokens.refreshToken)
      expect(okAfter).toBe(false)
    })

    it('singOut with invalid/expired accessToken does not throw', async () => {
      await expect(
        service.singOut(signOutUserId, 'invalid.token.value'),
      ).resolves.not.toThrow()
    })

    it('singOut without id throws INVALID_ARGUMENT', async () => {
      await expect(service.singOut(undefined, signOutAccessToken)).rejects.toEqual(
        new RpcException({
          code: status.INVALID_ARGUMENT,
          message: 'Invalid user id',
        }),
      )
    })
  })
})
