import { Test, TestingModule } from '@nestjs/testing';
import { RpcException } from '@nestjs/microservices';
import { PrismaClient, ScopeType as PrismaScopeType } from '../../../pwa-prisma/src';
import { PixelTokenService } from './pixel-token.core.service';
import { PixelTokenRepository } from './pixel-token.repository';
import { PrismaService } from '../../../pwa-prisma/src';
import { ScopeType } from '../../../pwa-shared/src/types/org/roles/enums/scope.enum';

const USER_ID = 'pt-spec-user-001';
const CAMPAIGN_ID = 'pt-spec-campaign-001';
const TOKEN_PREFIX = `pt-spec-${Date.now()}`;

const userPayload = {
  id: USER_ID,
  scope: ScopeType.CAMPAIGN,
  contextId: CAMPAIGN_ID,
  username: 'pt-spec-user',
};

describe('PixelTokenService — integration', () => {
  let service: PixelTokenService;
  let prisma: PrismaService;
  let roleId: number;

  beforeAll(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [PixelTokenService, PixelTokenRepository, PrismaService],
    }).compile();

    service = module.get(PixelTokenService);
    prisma = module.get(PrismaService);

    // cleanup
    await prisma.pixelToken.deleteMany({ where: { campaignId: CAMPAIGN_ID } });
    await prisma.campaignUser.deleteMany({ where: { campaignId: CAMPAIGN_ID } });
    await prisma.campaign.deleteMany({ where: { id: CAMPAIGN_ID } });
    await prisma.userProfile.deleteMany({ where: { id: USER_ID } });
    await prisma.role.deleteMany({ where: { name: 'PT Spec Owner' } });

    const role = await prisma.role.create({
      data: { name: 'PT Spec Owner', scope: PrismaScopeType.CAMPAIGN, priority: 10 },
    });
    roleId = role.id;

    await prisma.userProfile.create({
      data: {
        id: USER_ID,
        username: 'pt-spec-user',
        email: 'pt-spec@test.com',
        scope: PrismaScopeType.CAMPAIGN,
        status: 'active',
      },
    });

    await prisma.campaign.create({ data: { id: CAMPAIGN_ID, name: 'PT Spec Campaign' } });

    await prisma.campaignUser.create({
      data: { userProfileId: USER_ID, campaignId: CAMPAIGN_ID, roleId },
    });
  });

  afterAll(async () => {
    await prisma.pixelToken.deleteMany({ where: { campaignId: CAMPAIGN_ID } }).catch(() => {});
    await prisma.campaignUser.deleteMany({ where: { campaignId: CAMPAIGN_ID } }).catch(() => {});
    await prisma.campaign.deleteMany({ where: { id: CAMPAIGN_ID } }).catch(() => {});
    await prisma.userProfile.deleteMany({ where: { id: USER_ID } }).catch(() => {});
    await prisma.role.deleteMany({ where: { id: roleId } }).catch(() => {});
    await prisma.$disconnect();
  });

  // ─── create ───────────────────────────────────────────────────────────────

  describe('create', () => {
    it('creates a pixel token linked to campaign', async () => {
      const result = await service.create(
        { id: `${TOKEN_PREFIX}-1`, token: `${TOKEN_PREFIX}-tok-1`, description: 'Test token', ownerId: USER_ID },
        userPayload as any,
      );
      expect(result.id).toBe(`${TOKEN_PREFIX}-1`);
      expect(result.token).toBe(`${TOKEN_PREFIX}-tok-1`);
      expect(result.campaignId).toBe(CAMPAIGN_ID);
    });

    it('throws when user has no campaign or team membership', async () => {
      const noMemberUser = { ...userPayload, id: 'no-member-user-000' };
      await expect(
        service.create(
          { id: `${TOKEN_PREFIX}-none`, token: `${TOKEN_PREFIX}-tok-none`, ownerId: 'no-member-user-000' },
          noMemberUser as any,
        ),
      ).rejects.toMatchObject({ error: { code: 9 } });
    });
  });

  // ─── findAll ──────────────────────────────────────────────────────────────

  describe('findAll', () => {
    it('returns tokens scoped to campaign', async () => {
      const result = await service.findAll(
        { limit: 10, offset: 0 },
        {},
        userPayload as any,
      );
      expect(result.total).toBeGreaterThanOrEqual(1);
      expect(result.pixelTokens.every((t: any) => t.campaignId === CAMPAIGN_ID)).toBe(true);
    });

    it('filters by search term (token value)', async () => {
      const result = await service.findAll(
        { limit: 10, offset: 0 },
        { search: TOKEN_PREFIX },
        userPayload as any,
      );
      expect(result.total).toBeGreaterThanOrEqual(1);
    });
  });

  // ─── findOne ──────────────────────────────────────────────────────────────

  describe('findOne', () => {
    it('returns token by id', async () => {
      const token = await service.findOne(`${TOKEN_PREFIX}-1`);
      expect(token?.id).toBe(`${TOKEN_PREFIX}-1`);
    });

    it('returns null for unknown id', async () => {
      const token = await service.findOne('unknown-id-000');
      expect(token).toBeNull();
    });
  });

  // ─── update ───────────────────────────────────────────────────────────────

  describe('update', () => {
    const NEW_TOKEN = `${TOKEN_PREFIX}-tok-updated`;

    it('updates token value and syncs id with new token', async () => {
      const result = await service.update({
        id: `${TOKEN_PREFIX}-1`,
        token: NEW_TOKEN,
        description: 'Updated desc',
      });
      // id must now equal the new token value
      expect(result.id).toBe(NEW_TOKEN);
      expect(result.token).toBe(NEW_TOKEN);
      expect(result.description).toBe('Updated desc');
    });

    it('skips token update when token is empty (proto3 empty string → undefined)', async () => {
      const before = await service.findOne(NEW_TOKEN);
      const result = await service.update({
        id: NEW_TOKEN,
        token: '',       // proto3 sends "" for unset fields
        description: 'Desc only',
      });
      // id and token must remain unchanged
      expect(result.id).toBe(NEW_TOKEN);
      expect(result.token).toBe(NEW_TOKEN);
      expect(result.description).toBe('Desc only');
    });
  });

  // ─── remove ───────────────────────────────────────────────────────────────

  describe('remove', () => {
    it('hard-deletes token when no sessions or logs reference it', async () => {
      const tokenId = `${TOKEN_PREFIX}-2`;
      await service.create(
        { id: tokenId, token: `${TOKEN_PREFIX}-tok-2`, description: 'To delete', ownerId: USER_ID },
        userPayload as any,
      );

      const result = await service.remove(tokenId);
      expect(result.success).toBe(true);

      const gone = await prisma.pixelToken.findUnique({ where: { id: tokenId } });
      expect(gone).toBeNull();
    });

    it('soft-deletes (sets status=inactive) when pwa session exists', async () => {
      const tokenId = `${TOKEN_PREFIX}-3`;
      await service.create(
        { id: tokenId, token: `${TOKEN_PREFIX}-tok-3`, description: 'Soft delete', ownerId: USER_ID },
        userPayload as any,
      );

      // Create a PwaSession that references this pixel token
      await prisma.pwaSession.create({
        data: { pixelId: tokenId },
      });

      const result = await service.remove(tokenId);
      expect(result.success).toBe(true);

      const record = await prisma.pixelToken.findUnique({ where: { id: tokenId } });
      expect(record?.status).toBe('inactive');

      // cleanup
      await prisma.pwaSession.deleteMany({ where: { pixelId: tokenId } });
      await prisma.pixelToken.delete({ where: { id: tokenId } });
    });
  });
});
