import { Test, TestingModule } from '@nestjs/testing';
import { PixelTokenService } from './pixel-token.core.service';
import { PixelTokenRepository } from './pixel-token.repository';
import { PrismaService } from '../../../pwa-prisma/src';
import { ScopeType } from '../../../pwa-shared/src/types/org/roles/enums/scope.enum';

const USER_ID = 'pt-spec-user-001';
const CAMPAIGN_ID = 'pt-spec-organization-001';

// `id` is now an internal uuid; the Facebook Pixel ID lives in `pixelId`
// (BigInt in the DB, numeric string over the wire).
const TOKEN_UUID = 'pt-spec-uuid-0001';
const PIXEL_ID_STR = '1326814832983541';
const PIXEL_ID_BIG = BigInt(PIXEL_ID_STR);
const TOKEN_VALUE = 'EAA-pt-spec-tok-1';

const userPayload = {
  id: USER_ID,
  scope: ScopeType.CAMPAIGN,
  contextId: CAMPAIGN_ID,
  username: 'pt-spec-user',
};

// A PixelToken row as Prisma returns it: `id` = uuid, `pixelId` = BigInt.
const dbToken = (overrides: Partial<Record<string, unknown>> = {}) => ({
  id: TOKEN_UUID,
  pixelId: PIXEL_ID_BIG,
  token: TOKEN_VALUE,
  description: 'Test token',
  ownerId: USER_ID,
  status: 'active',
  orgId: CAMPAIGN_ID,
  teamId: null,
  createdAt: new Date('2026-01-01T00:00:00Z'),
  updatedAt: new Date('2026-01-01T00:00:00Z'),
  ...overrides,
});

describe('PixelTokenService', () => {
  let service: PixelTokenService;
  let prisma: {
    pixelToken: {
      create: jest.Mock;
      findMany: jest.Mock;
      count: jest.Mock;
      findUnique: jest.Mock;
      update: jest.Mock;
      delete: jest.Mock;
    };
    organizationUser: { findFirst: jest.Mock };
    teamUser: { findFirst: jest.Mock };
    eventPixel: { count: jest.Mock };
    pwaSession: { count: jest.Mock };
    pwaPixel: { deleteMany: jest.Mock };
    $transaction: jest.Mock;
  };

  beforeEach(async () => {
    prisma = {
      pixelToken: {
        create: jest.fn(),
        findMany: jest.fn(),
        count: jest.fn(),
        findUnique: jest.fn(),
        update: jest.fn(),
        delete: jest.fn(),
      },
      organizationUser: { findFirst: jest.fn() },
      teamUser: { findFirst: jest.fn() },
      eventPixel: { count: jest.fn() },
      pwaSession: { count: jest.fn() },
      pwaPixel: { deleteMany: jest.fn() },
      // Supports both usages: an array of promises (findAll) and a callback
      // transaction (delete), which receives the client as `tx`.
      $transaction: jest.fn((arg: unknown) =>
        typeof arg === 'function'
          ? (arg as (tx: unknown) => unknown)(prisma)
          : Promise.all(arg as unknown[]),
      ),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [PixelTokenService, PixelTokenRepository, PrismaService],
    })
      .overrideProvider(PrismaService)
      .useValue(prisma)
      .compile();

    service = module.get(PixelTokenService);
  });

  // ─── create ───────────────────────────────────────────────────────────────

  describe('create', () => {
    it('creates a pixel token linked to organization', async () => {
      prisma.organizationUser.findFirst.mockResolvedValue({ orgId: CAMPAIGN_ID });
      prisma.teamUser.findFirst.mockResolvedValue(null);
      prisma.pixelToken.create.mockResolvedValue(dbToken());

      const result = await service.create(
        {
          pixelId: PIXEL_ID_STR,
          token: TOKEN_VALUE,
          description: 'Test token',
          ownerId: USER_ID,
        },
        userPayload as any,
      );

      // Repo receives the pixel id as a BigInt; the wire type is a string.
      expect(prisma.pixelToken.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          pixelId: PIXEL_ID_BIG,
          token: TOKEN_VALUE,
          ownerId: USER_ID,
          orgId: CAMPAIGN_ID,
        }),
      });
      expect(result.id).toBe(TOKEN_UUID);
      expect(result.pixelId).toBe(PIXEL_ID_STR);
      expect(result.token).toBe(TOKEN_VALUE);
      expect(result.orgId).toBe(CAMPAIGN_ID);
    });

    it('throws when user has no organization or team membership', async () => {
      prisma.organizationUser.findFirst.mockResolvedValue(null);
      prisma.teamUser.findFirst.mockResolvedValue(null);

      await expect(
        service.create(
          {
            pixelId: PIXEL_ID_STR,
            token: `${TOKEN_VALUE}-none`,
            ownerId: 'no-member-user-000',
          },
          { ...userPayload, id: 'no-member-user-000' } as any,
        ),
      ).rejects.toMatchObject({ error: { code: 9 } });

      expect(prisma.pixelToken.create).not.toHaveBeenCalled();
    });
  });

  // ─── findAll ──────────────────────────────────────────────────────────────

  describe('findAll', () => {
    it('returns tokens scoped to organization with pixelId serialized to string', async () => {
      prisma.pixelToken.findMany.mockResolvedValue([dbToken()]);
      prisma.pixelToken.count.mockResolvedValue(1);

      const result = await service.findAll(
        { limit: 10, offset: 0 },
        {},
        userPayload as any,
      );

      expect(result.total).toBe(1);
      expect(result.pixelTokens.every((t: any) => t.orgId === CAMPAIGN_ID)).toBe(true);
      expect(result.pixelTokens[0].pixelId).toBe(PIXEL_ID_STR);
    });

    it('filters by search term (token value)', async () => {
      prisma.pixelToken.findMany.mockResolvedValue([dbToken()]);
      prisma.pixelToken.count.mockResolvedValue(1);

      const result = await service.findAll(
        { limit: 10, offset: 0 },
        { search: TOKEN_VALUE },
        userPayload as any,
      );

      expect(result.total).toBe(1);
      // the search term reaches the query
      const whereArg = prisma.pixelToken.findMany.mock.calls[0][0].where;
      expect(JSON.stringify(whereArg)).toContain(TOKEN_VALUE);
    });
  });

  // ─── findOne ──────────────────────────────────────────────────────────────

  describe('findOne', () => {
    it('returns token by id with pixelId serialized', async () => {
      prisma.pixelToken.findUnique.mockResolvedValue(dbToken());

      const token = await service.findOne(TOKEN_UUID);

      expect(prisma.pixelToken.findUnique).toHaveBeenCalledWith({ where: { id: TOKEN_UUID } });
      expect(token?.id).toBe(TOKEN_UUID);
      expect(token?.pixelId).toBe(PIXEL_ID_STR);
    });

    it('returns null for unknown id', async () => {
      prisma.pixelToken.findUnique.mockResolvedValue(null);

      const token = await service.findOne('unknown-id-000');
      expect(token).toBeNull();
    });
  });

  // ─── update ───────────────────────────────────────────────────────────────

  describe('update', () => {
    const NEW_TOKEN = 'EAA-pt-spec-tok-updated';
    const NEW_PIXEL_ID_STR = '9998887776665';
    const NEW_PIXEL_ID_BIG = BigInt(NEW_PIXEL_ID_STR);

    it('updates token, pixelId and description while keeping the uuid id', async () => {
      prisma.pixelToken.update.mockResolvedValue(
        dbToken({
          token: NEW_TOKEN,
          pixelId: NEW_PIXEL_ID_BIG,
          description: 'Updated desc',
        }),
      );

      const result = await service.update({
        id: TOKEN_UUID,
        pixelId: NEW_PIXEL_ID_STR,
        token: NEW_TOKEN,
        description: 'Updated desc',
      });

      expect(prisma.pixelToken.update).toHaveBeenCalledWith({
        where: { id: TOKEN_UUID },
        data: expect.objectContaining({
          token: NEW_TOKEN,
          pixelId: NEW_PIXEL_ID_BIG,
          description: 'Updated desc',
        }),
      });
      // id is the stable internal uuid — no longer synced to the token value
      expect(result.id).toBe(TOKEN_UUID);
      expect(result.token).toBe(NEW_TOKEN);
      expect(result.pixelId).toBe(NEW_PIXEL_ID_STR);
      expect(result.description).toBe('Updated desc');
    });

    it('skips token update when token is empty (proto3 empty string → undefined)', async () => {
      prisma.pixelToken.update.mockResolvedValue(
        dbToken({ token: TOKEN_VALUE, description: 'Desc only' }),
      );

      const result = await service.update({
        id: TOKEN_UUID,
        token: '', // proto3 sends "" for unset fields
        description: 'Desc only',
      });

      // token must not be part of the update payload when empty
      const dataArg = prisma.pixelToken.update.mock.calls[0][0].data;
      expect(dataArg).not.toHaveProperty('token');
      expect(dataArg.description).toBe('Desc only');

      expect(result.id).toBe(TOKEN_UUID);
      expect(result.token).toBe(TOKEN_VALUE);
      expect(result.description).toBe('Desc only');
    });
  });

  // ─── remove ───────────────────────────────────────────────────────────────

  describe('remove', () => {
    it('hard-deletes token when no event pixels or sessions reference it', async () => {
      prisma.eventPixel.count.mockResolvedValue(0);
      prisma.pwaSession.count.mockResolvedValue(0);
      prisma.pixelToken.delete.mockResolvedValue(dbToken());

      const result = await service.remove(TOKEN_UUID);

      expect(result.success).toBe(true);
      expect(prisma.pixelToken.delete).toHaveBeenCalledWith({ where: { id: TOKEN_UUID } });
      expect(prisma.pwaPixel.deleteMany).not.toHaveBeenCalled();
      expect(prisma.pixelToken.update).not.toHaveBeenCalled();
    });

    it('soft-deletes (sets status=inactive) when a pwa session exists', async () => {
      prisma.eventPixel.count.mockResolvedValue(0);
      prisma.pwaSession.count.mockResolvedValue(1);
      prisma.pwaPixel.deleteMany.mockResolvedValue({ count: 2 });
      prisma.pixelToken.update.mockResolvedValue(dbToken({ status: 'inactive' }));

      const result = await service.remove(TOKEN_UUID);

      expect(result.success).toBe(true);
      expect(prisma.pwaPixel.deleteMany).toHaveBeenCalledWith({
        where: { pixelTokenId: TOKEN_UUID },
      });
      expect(prisma.pixelToken.update).toHaveBeenCalledWith({
        where: { id: TOKEN_UUID },
        data: { status: 'inactive' },
      });
      expect(prisma.pixelToken.delete).not.toHaveBeenCalled();
    });
  });
});
