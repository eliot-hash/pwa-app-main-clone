import { Test, TestingModule } from '@nestjs/testing';
import { RpcException } from '@nestjs/microservices';
import { status } from '@grpc/grpc-js';
import * as crypto from 'crypto';
import Redis from 'ioredis';

import { TelegramAuthService } from './telegram-auth.service';
import { TelegramRepository } from './telegram.repository';
import { TelegramSessionService } from '../session/telegram-session.service';
import { TelegramBotApiService } from '../bot/telegram-bot.api.service';
import { PrismaService } from '../../../pwa-prisma/src/prisma.service';
import { REDIS_CLIENT } from '../session/redis.provider';
import { SessionMode } from '../common/dto/telegram-session.dto';
import { ScopeType } from '../../../pwa-shared/src/types/org/roles/enums/scope.enum';

const BOT_TOKEN = 'test_bot_token_for_specs';
const BOT_USERNAME = 'test_bot';

function generateHash(data: {
  id: number | string;
  firstName?: string;
  lastName?: string;
  username?: string;
  photoUrl?: string;
  authDate: number;
}): string {
  const mapping: Record<string, string> = {
    auth_date: String(data.authDate),
    id: String(data.id),
  };
  if (data.firstName) mapping.first_name = data.firstName;
  if (data.lastName) mapping.last_name = data.lastName;
  if (data.username) mapping.username = data.username;
  if (data.photoUrl) mapping.photo_url = data.photoUrl;

  const dataCheckString = Object.keys(mapping)
    .sort()
    .map((k) => `${k}=${mapping[k]}`)
    .join('\n');

  const secretKey = crypto.createHash('sha256').update(BOT_TOKEN).digest();
  return crypto.createHmac('sha256', secretKey).update(dataCheckString).digest('hex');
}

describe('TelegramAuthService', () => {
  let service: TelegramAuthService;
  let repo: TelegramRepository;
  let sessionService: TelegramSessionService;
  let prisma: PrismaService;
  let redis: Redis;
  let mockBotApi: jest.Mocked<TelegramBotApiService>;

  const now = Math.floor(Date.now() / 1000);
  const TEST_TG_ID = 777000111;
  const TEST_TG_ID_2 = 777000222;

  beforeAll(async () => {
    process.env.TELEGRAM_BOT_TOKEN = BOT_TOKEN;
    process.env.TELEGRAM_BOT_USERNAME = BOT_USERNAME;

    mockBotApi = {
      sendConfirmButton: jest.fn().mockResolvedValue(undefined),
      answerCallbackQuery: jest.fn().mockResolvedValue(undefined),
      sendMessage: jest.fn().mockResolvedValue(undefined),
    } as any;

    const redisClient = new Redis({
      host: process.env.REDIS_HOST || 'localhost',
      port: parseInt(process.env.REDIS_PORT || '6379', 10),
    });

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        TelegramAuthService,
        TelegramRepository,
        TelegramSessionService,
        PrismaService,
        { provide: TelegramBotApiService, useValue: mockBotApi },
        { provide: REDIS_CLIENT, useValue: redisClient },
      ],
    }).compile();

    service = module.get(TelegramAuthService);
    repo = module.get(TelegramRepository);
    sessionService = module.get(TelegramSessionService);
    prisma = module.get(PrismaService);
    redis = redisClient;

    // Clean up any leftover test data
    await prisma.userProfile.deleteMany({
      where: { tgId: { in: [BigInt(TEST_TG_ID), BigInt(TEST_TG_ID_2)] } },
    });
  });

  afterAll(async () => {
    await prisma.userProfile.deleteMany({
      where: { tgId: { in: [BigInt(TEST_TG_ID), BigInt(TEST_TG_ID_2)] } },
    });
    await prisma.$disconnect();
    await redis.quit();
  });

  beforeEach(() => {
    mockBotApi.sendConfirmButton.mockClear();
    mockBotApi.answerCallbackQuery.mockClear();
    mockBotApi.sendMessage.mockClear();
  });

  // ─── verifyHash ──────────────────────────────────────────────────────────────

  describe('verifyHash', () => {
    it('passes for a valid hash', () => {
      const hash = generateHash({ id: TEST_TG_ID, firstName: 'Test', authDate: now });
      expect(() =>
        service.verifyHash({ id: TEST_TG_ID, firstName: 'Test', authDate: now, hash } as any),
      ).not.toThrow();
    });

    it('throws UNAUTHENTICATED for invalid hash', async () => {
      expect(() =>
        service.verifyHash({ id: TEST_TG_ID, authDate: now, hash: 'bad_hash' } as any),
      ).toThrow(
        expect.objectContaining({
          error: expect.objectContaining({ code: status.UNAUTHENTICATED }),
        }),
      );
    });

    it('throws UNAUTHENTICATED for expired auth_date', () => {
      const expiredDate = now - 90000; // >86400s ago
      const hash = generateHash({ id: TEST_TG_ID, authDate: expiredDate });
      expect(() =>
        service.verifyHash({ id: TEST_TG_ID, authDate: expiredDate, hash } as any),
      ).toThrow(
        expect.objectContaining({
          error: expect.objectContaining({ code: status.UNAUTHENTICATED }),
        }),
      );
    });
  });

  // ─── resolveUser ─────────────────────────────────────────────────────────────

  describe('resolveUser', () => {
    it('returns existing userId when tgId already in DB', async () => {
      // Pre-create user with tgId
      const existing = await prisma.userProfile.create({
        data: {
          username: `tg_spec_existing_${TEST_TG_ID}`,
          tgId: BigInt(TEST_TG_ID),
          email: null,
          passwordHash: null,
          scope: ScopeType.CAMPAIGN,
          status: 'active',
        },
      });

      const hash = generateHash({ id: TEST_TG_ID, firstName: 'Test', authDate: now });
      const result = await service.resolveUser({
        id: TEST_TG_ID,
        firstName: 'Test',
        authDate: now,
        hash,
      } as any);

      expect(result.userId).toBe(existing.id);

      await prisma.userProfile.delete({ where: { id: existing.id } });
    });

    it('creates a new user when tgId not in DB and returns new userId', async () => {
      await prisma.userProfile.deleteMany({
        where: { tgId: BigInt(TEST_TG_ID_2) },
      });

      const hash = generateHash({ id: TEST_TG_ID_2, username: 'newbotuser', authDate: now });
      const result = await service.resolveUser({
        id: TEST_TG_ID_2,
        username: 'newbotuser',
        authDate: now,
        hash,
      } as any);

      expect(result.userId).toBeDefined();

      const created = await prisma.userProfile.findFirst({
        where: { tgId: BigInt(TEST_TG_ID_2) },
      });
      expect(created).not.toBeNull();
      expect(created!.username).toBe('newbotuser');

      await prisma.userProfile.delete({ where: { id: created!.id } });
    });

    it('throws UNAUTHENTICATED for invalid hash', async () => {
      await expect(
        service.resolveUser({ id: TEST_TG_ID, authDate: now, hash: 'invalid' } as any),
      ).rejects.toBeInstanceOf(RpcException);
    });
  });

  // ─── linkToUser ──────────────────────────────────────────────────────────────

  describe('linkToUser', () => {
    let existingUserId: string;

    beforeAll(async () => {
      const user = await prisma.userProfile.create({
        data: {
          username: 'tg_spec_link_target',
          email: 'tg_spec_link@test.local',
          passwordHash: 'dummy',
          tgId: null,
          scope: ScopeType.CAMPAIGN,
          status: 'active',
        },
      });
      existingUserId = user.id;
    });

    afterAll(async () => {
      await prisma.userProfile.deleteMany({
        where: { username: { in: ['tg_spec_link_target', 'tg_spec_link2_target'] } },
      });
      await prisma.userProfile.deleteMany({
        where: { tgId: BigInt(TEST_TG_ID) },
      });
    });

    it('links tgId to user successfully', async () => {
      const hash = generateHash({ id: TEST_TG_ID, firstName: 'Link', authDate: now });
      const result = await service.linkToUser({
        userId: existingUserId,
        tgId: String(TEST_TG_ID),
        firstName: 'Link',
        authDate: now,
        hash,
      } as any);

      expect(result.success).toBe(true);

      const updated = await prisma.userProfile.findUnique({ where: { id: existingUserId } });
      expect(updated!.tgId).toBe(BigInt(TEST_TG_ID));
    });

    it('returns success when already linked to the same user', async () => {
      const hash = generateHash({ id: TEST_TG_ID, firstName: 'Link', authDate: now });
      const result = await service.linkToUser({
        userId: existingUserId,
        tgId: String(TEST_TG_ID),
        firstName: 'Link',
        authDate: now,
        hash,
      } as any);

      expect(result.success).toBe(true);
    });

    it('throws ALREADY_EXISTS when tgId linked to different user', async () => {
      const otherUser = await prisma.userProfile.create({
        data: {
          username: 'tg_spec_link2_target',
          email: 'tg_spec_link2@test.local',
          passwordHash: 'dummy',
          tgId: null,
          scope: ScopeType.CAMPAIGN,
          status: 'active',
        },
      });

      const hash = generateHash({ id: TEST_TG_ID, firstName: 'Link', authDate: now });
      await expect(
        service.linkToUser({
          userId: otherUser.id,
          tgId: String(TEST_TG_ID),
          firstName: 'Link',
          authDate: now,
          hash,
        } as any),
      ).rejects.toEqual(
        expect.objectContaining({
          error: expect.objectContaining({ code: status.ALREADY_EXISTS }),
        }),
      );

      await prisma.userProfile.delete({ where: { id: otherUser.id } });
    });
  });

  // ─── unlinkTelegram ──────────────────────────────────────────────────────────

  describe('unlinkTelegram', () => {
    const UNLINK_TG_ID = 777000333;
    let emailUserId: string;
    let tgOnlyUserId: string;

    beforeAll(async () => {
      await prisma.userProfile.deleteMany({
        where: { username: { in: ['tg_spec_unlink_email', 'tg_spec_unlink_tgonly'] } },
      });

      const emailUser = await prisma.userProfile.create({
        data: {
          username: 'tg_spec_unlink_email',
          email: 'tg_unlink@test.local',
          passwordHash: 'dummy_hash',
          tgId: BigInt(UNLINK_TG_ID),
          scope: ScopeType.CAMPAIGN,
          status: 'active',
        },
      });
      emailUserId = emailUser.id;

      const tgUser = await prisma.userProfile.create({
        data: {
          username: 'tg_spec_unlink_tgonly',
          email: null,
          passwordHash: null,
          tgId: BigInt(UNLINK_TG_ID + 1),
          scope: ScopeType.CAMPAIGN,
          status: 'active',
        },
      });
      tgOnlyUserId = tgUser.id;
    });

    afterAll(async () => {
      await prisma.userProfile.deleteMany({
        where: { username: { in: ['tg_spec_unlink_email', 'tg_spec_unlink_tgonly'] } },
      });
    });

    it('successfully unlinks tgId from user with email/password', async () => {
      const result = await service.unlinkTelegram({ userId: emailUserId });

      expect(result.success).toBe(true);
      expect(result.message).toContain('unlinked');

      const updated = await prisma.userProfile.findUnique({ where: { id: emailUserId } });
      expect(updated!.tgId).toBeNull();
    });

    it('returns success when tgId is already null (idempotent)', async () => {
      // emailUser already has tgId=null from previous test
      const result = await service.unlinkTelegram({ userId: emailUserId });
      expect(result.success).toBe(true);
    });

    it('throws FAILED_PRECONDITION for Telegram-only user (no passwordHash)', async () => {
      await expect(
        service.unlinkTelegram({ userId: tgOnlyUserId }),
      ).rejects.toEqual(
        expect.objectContaining({
          error: expect.objectContaining({ code: status.FAILED_PRECONDITION }),
        }),
      );

      // tgId should remain intact
      const unchanged = await prisma.userProfile.findUnique({ where: { id: tgOnlyUserId } });
      expect(unchanged!.tgId).toBe(BigInt(UNLINK_TG_ID + 1));
    });

    it('throws NOT_FOUND for non-existent userId', async () => {
      await expect(
        service.unlinkTelegram({ userId: '00000000-0000-0000-0000-000000000000' }),
      ).rejects.toEqual(
        expect.objectContaining({
          error: expect.objectContaining({ code: status.NOT_FOUND }),
        }),
      );
    });
  });

  // ─── initSession ─────────────────────────────────────────────────────────────

  describe('initSession', () => {
    it('creates a pending session and returns bot deep link', async () => {
      const token = 'spec_init_token_' + Date.now();
      const result = await service.initSession({ token, mode: SessionMode.AUTH, userId: '' });

      expect(result.botUrl).toBe(`https://t.me/${BOT_USERNAME}?start=${token}`);

      const session = await sessionService.get(token);
      expect(session).not.toBeNull();
      expect(session!.status).toBe('pending');
      expect(session!.mode).toBe(SessionMode.AUTH);

      await sessionService.delete(token);
    });

    it('throws INTERNAL when TELEGRAM_BOT_USERNAME is not set', async () => {
      const saved = process.env.TELEGRAM_BOT_USERNAME;
      delete process.env.TELEGRAM_BOT_USERNAME;

      await expect(
        service.initSession({ token: 'any', mode: SessionMode.AUTH, userId: '' }),
      ).rejects.toBeInstanceOf(RpcException);

      process.env.TELEGRAM_BOT_USERNAME = saved;
    });
  });

  // ─── getSessionStatus ─────────────────────────────────────────────────────────

  describe('getSessionStatus', () => {
    it('returns status=expired for unknown token', async () => {
      const result = await service.getSessionStatus({ token: 'nonexistent_token_xyz' });
      expect(result.status).toBe('expired');
    });

    it('returns pending status for a fresh session', async () => {
      const token = 'spec_status_pending_' + Date.now();
      await sessionService.create(token, { mode: SessionMode.AUTH, status: 'pending' });

      const result = await service.getSessionStatus({ token });
      expect(result.status).toBe('pending');
      expect(result.mode).toBe(SessionMode.AUTH);

      await sessionService.delete(token);
    });

    it('returns confirmed status with tgData when session is confirmed', async () => {
      const token = 'spec_status_confirmed_' + Date.now();
      await sessionService.create(token, {
        mode: SessionMode.AUTH,
        status: 'confirmed',
        tgData: {
          id: TEST_TG_ID,
          firstName: 'Bot',
          username: 'botuser',
          authDate: now,
          hash: 'testhash',
        },
      });

      const result = await service.getSessionStatus({ token });
      expect(result.status).toBe('confirmed');
      expect(result.tgId).toBe(TEST_TG_ID);
      expect(result.firstName).toBe('Bot');

      await sessionService.delete(token);
    });
  });

  // ─── handleWebhook ───────────────────────────────────────────────────────────

  describe('handleWebhook', () => {
    it('returns ok:true for invalid JSON body', async () => {
      const result = await service.handleWebhook('not json');
      expect(result.ok).toBe(true);
    });

    it('processes /start TOKEN — sets session to started and calls sendConfirmButton', async () => {
      const token = 'spec_webhook_start_' + Date.now();
      await sessionService.create(token, { mode: SessionMode.AUTH, status: 'pending' });

      const update = {
        message: {
          text: `/start ${token}`,
          from: { id: 55555, first_name: 'WebhookUser', username: 'whu' },
          chat: { id: 55555 },
        },
      };

      const result = await service.handleWebhook(JSON.stringify(update));
      expect(result.ok).toBe(true);

      const session = await sessionService.get(token);
      expect(session!.status).toBe('started');
      expect(session!.chatId).toBe(55555);
      expect(session!.tgData?.id).toBe(55555);
      expect(mockBotApi.sendConfirmButton).toHaveBeenCalledWith(55555, token, SessionMode.AUTH);

      await sessionService.delete(token);
    });

    it('ignores /start with no matching session', async () => {
      const update = {
        message: {
          text: '/start no_such_session_token',
          from: { id: 1, first_name: 'X' },
          chat: { id: 1 },
        },
      };

      const result = await service.handleWebhook(JSON.stringify(update));
      expect(result.ok).toBe(true);
      expect(mockBotApi.sendConfirmButton).not.toHaveBeenCalled();
    });

    it('processes confirm callback — sets session to confirmed', async () => {
      const token = 'spec_webhook_confirm_' + Date.now();
      await sessionService.create(token, { mode: SessionMode.AUTH, status: 'started', chatId: 66666 });

      const update = {
        callback_query: {
          id: 'cbq_001',
          data: `confirm:${token}`,
          message: { chat: { id: 66666 } },
        },
      };

      const result = await service.handleWebhook(JSON.stringify(update));
      expect(result.ok).toBe(true);

      const session = await sessionService.get(token);
      expect(session!.status).toBe('confirmed');
      expect(mockBotApi.answerCallbackQuery).toHaveBeenCalledWith('cbq_001', expect.any(String));

      await sessionService.delete(token);
    });

    it('processes cancel callback — deletes session', async () => {
      const token = 'spec_webhook_cancel_' + Date.now();
      await sessionService.create(token, { mode: SessionMode.AUTH, status: 'started', chatId: 77777 });

      const update = {
        callback_query: {
          id: 'cbq_002',
          data: `cancel:${token}`,
          message: { chat: { id: 77777 } },
        },
      };

      const result = await service.handleWebhook(JSON.stringify(update));
      expect(result.ok).toBe(true);

      const session = await sessionService.get(token);
      expect(session).toBeNull();
      expect(mockBotApi.answerCallbackQuery).toHaveBeenCalledWith('cbq_002', expect.any(String));
    });
  });
});
