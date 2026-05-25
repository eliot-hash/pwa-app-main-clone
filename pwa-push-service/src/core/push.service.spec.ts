import { Test, TestingModule } from '@nestjs/testing';
import { getQueueToken } from '@nestjs/bullmq';
import { PrismaClient, ScopeType as PrismaScopeType } from '@pwa/prisma';
import { PushService } from './push.service';
import { ScenarioRepository } from './scenario.repository';
import { WebPushService } from './web-push.service';
import { QUEUE_PUSH_TRANSLATION } from './constants';

// ─── Mocks ────────────────────────────────────────────────────────────────────

const mockWebPush = {
  sendNotifications: jest.fn().mockResolvedValue({ successCount: 1, failureCount: 0, deadEndpoints: [] }),
};

const mockTranslationQueue = {
  add: jest.fn().mockResolvedValue({ id: 'mock-job' }),
};

// ─── Seed IDs ─────────────────────────────────────────────────────────────────

const SPEC_CAMPAIGN_ID = 'push-spec-campaign-001';
const SPEC_USER_ID = 'push-spec-user-001';
const SPEC_PWA_ID = 'push-spec-pwa-001';
const SPEC_DOMAIN_ID = 'push-spec-domain-001';

const VAPID_PUBLIC = 'BPush_SpecPublicKey_AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA=';
const VAPID_PRIVATE = 'PushSpecPrivateKey_AAAAAAAAAAAAAAAAAAAAAAAAAAAA=';

const makeSub = (n: number) => ({
  endpoint: `https://fcm.googleapis.com/push-spec-sub-${n}`,
  p256dh: `p256dh-spec-${n}`,
  authKey: `auth-spec-${n}`,
  geo: 'UA',
  lang: 'en',
  timezone: 'Europe/Kyiv',
});

// ─── Suite ────────────────────────────────────────────────────────────────────

describe('PushService — integration', () => {
  let service: PushService;
  let prisma: PrismaClient;
  let roleId: number;

  beforeAll(async () => {
    prisma = new PrismaClient();

    // Seed: role, user, campaign, campaignUser, domain, pwaApp
    await prisma.pixelToken.deleteMany({ where: { campaignId: SPEC_CAMPAIGN_ID } }).catch(() => {});
    await prisma.pushSubscriber.deleteMany({ where: { pwaAppId: SPEC_PWA_ID } }).catch(() => {});
    await prisma.pushScenarioSet.deleteMany({ where: { createdBy: SPEC_USER_ID } }).catch(() => {});
    await prisma.pwaApp.deleteMany({ where: { id: SPEC_PWA_ID } }).catch(() => {});
    await prisma.domain.deleteMany({ where: { id: SPEC_DOMAIN_ID } }).catch(() => {});
    await prisma.campaignUser.deleteMany({ where: { campaignId: SPEC_CAMPAIGN_ID } }).catch(() => {});
    await prisma.campaign.deleteMany({ where: { id: SPEC_CAMPAIGN_ID } }).catch(() => {});
    await prisma.userProfile.deleteMany({ where: { id: SPEC_USER_ID } }).catch(() => {});
    await prisma.role.deleteMany({ where: { name: 'Push Spec Owner' } }).catch(() => {});

    const role = await prisma.role.create({
      data: { name: 'Push Spec Owner', scope: PrismaScopeType.CAMPAIGN, priority: 10 },
    });
    roleId = role.id;

    await prisma.userProfile.create({
      data: {
        id: SPEC_USER_ID,
        username: 'push-spec-user',
        email: 'push-spec@test.com',
        scope: PrismaScopeType.CAMPAIGN,
        status: 'active',
      },
    });

    await prisma.campaign.create({ data: { id: SPEC_CAMPAIGN_ID, name: 'Push Spec Campaign' } });

    await prisma.campaignUser.create({
      data: { userProfileId: SPEC_USER_ID, campaignId: SPEC_CAMPAIGN_ID, roleId },
    });

    await prisma.domain.create({
      data: { id: SPEC_DOMAIN_ID, hostname: 'push-spec.example.com' },
    });

    await prisma.pwaApp.create({
      data: {
        id: SPEC_PWA_ID,
        name: 'Push Spec PWA',
        campaignId: SPEC_CAMPAIGN_ID,
        domainId: SPEC_DOMAIN_ID,
        status: 'published',
        vapidPublicKey: VAPID_PUBLIC,
        vapidPrivateKey: VAPID_PRIVATE,
        vapidSubject: 'mailto:admin@flexpwa.com',
        mainLocale: 'en',
      },
    });

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        PushService,
        ScenarioRepository,
        { provide: WebPushService, useValue: mockWebPush },
        { provide: getQueueToken(QUEUE_PUSH_TRANSLATION), useValue: mockTranslationQueue },
      ],
    }).compile();

    service = module.get(PushService);
  });

  afterAll(async () => {
    await prisma.pushSendLog.deleteMany({ where: { pwaAppId: SPEC_PWA_ID } }).catch(() => {});
    await prisma.pushSubscriber.deleteMany({ where: { pwaAppId: SPEC_PWA_ID } }).catch(() => {});
    await prisma.pushScenarioSet.deleteMany({ where: { createdBy: SPEC_USER_ID } }).catch(() => {});
    await prisma.pwaApp.deleteMany({ where: { id: SPEC_PWA_ID } }).catch(() => {});
    await prisma.domain.deleteMany({ where: { id: SPEC_DOMAIN_ID } }).catch(() => {});
    await prisma.campaignUser.deleteMany({ where: { campaignId: SPEC_CAMPAIGN_ID } }).catch(() => {});
    await prisma.campaign.deleteMany({ where: { id: SPEC_CAMPAIGN_ID } }).catch(() => {});
    await prisma.userProfile.deleteMany({ where: { id: SPEC_USER_ID } }).catch(() => {});
    await prisma.role.deleteMany({ where: { id: roleId } }).catch(() => {});
    await prisma.$disconnect();
  });

  beforeEach(() => jest.clearAllMocks());

  // ─── getPushConfig ─────────────────────────────────────────────────────────

  describe('getPushConfig', () => {
    it('returns VAPID public key for a valid PWA', async () => {
      const result = await service.getPushConfig(SPEC_PWA_ID);
      expect(result.vapidPublicKey).toBe(VAPID_PUBLIC);
    });

    it('throws when VAPID is not configured', async () => {
      await expect(service.getPushConfig('no-such-pwa-id')).rejects.toThrow(
        'VAPID not configured for this PWA',
      );
    });
  });

  // ─── registerSubscriber ────────────────────────────────────────────────────

  describe('registerSubscriber', () => {
    it('creates a new subscriber', async () => {
      const result = await service.registerSubscriber(SPEC_PWA_ID, makeSub(1) as any);
      expect(result.success).toBe(true);

      const saved = await prisma.pushSubscriber.findFirst({
        where: { pwaAppId: SPEC_PWA_ID, endpoint: makeSub(1).endpoint },
      });
      expect(saved?.geo).toBe('UA');
      expect(saved?.lang).toBe('en');
      expect(saved?.isPushEnabled).toBe(true);
    });

    it('upserts existing subscriber on re-registration', async () => {
      await service.registerSubscriber(SPEC_PWA_ID, { ...makeSub(1), lang: 'uk' } as any);
      const subs = await prisma.pushSubscriber.findMany({
        where: { pwaAppId: SPEC_PWA_ID, endpoint: makeSub(1).endpoint },
      });
      expect(subs).toHaveLength(1);
      expect(subs[0].lang).toBe('uk');
    });
  });

  // ─── updateSubscriberState ─────────────────────────────────────────────────

  describe('updateSubscriberState', () => {
    it('updates subscriber funnel flags', async () => {
      const result = await service.updateSubscriberState({
        pwaAppId: SPEC_PWA_ID,
        hasRegistration: true,
      } as any);
      expect(result.success).toBe(true);

      const sub = await prisma.pushSubscriber.findFirst({
        where: { pwaAppId: SPEC_PWA_ID },
      });
      expect(sub?.hasRegistration).toBe(true);
    });
  });

  // ─── createScenario ────────────────────────────────────────────────────────

  describe('createScenario', () => {
    let scenarioId: string;

    it('creates a global scenario with slots and rules', async () => {
      const result = await service.createScenario(
        {
          name: 'Global Spec Scenario',
          scopeType: 'global',
          isActive: true,
          slots: [
            {
              dayOfWeek: 1,
              isActive: true,
              rules: [
                {
                  conditionType: 'install_no_reg',
                  timeLocal: '09:00',
                  titleTemplate: 'Register now! {pwa_name}',
                  bodyTemplate: 'Complete registration to unlock rewards',
                  baseLanguage: 'en',
                  isActive: true,
                },
                {
                  conditionType: 'reg_no_dep',
                  timeLocal: '09:00',
                  titleTemplate: 'Make your first deposit',
                  bodyTemplate: 'Get bonus on first deposit',
                  baseLanguage: 'en',
                  isActive: true,
                },
              ],
            },
          ],
        } as any,
        SPEC_USER_ID,
      );

      expect(result.id).toBeDefined();
      expect(result.name).toBe('Global Spec Scenario');
      expect(result.scopeType).toBe('global');
      expect(result.priority).toBe(10);
      expect(result.slots).toHaveLength(1);
      expect(result.slots[0].rules).toHaveLength(2);

      scenarioId = result.id;
    });

    it('queues translation jobs for all new rules', () => {
      expect(mockTranslationQueue.add).toHaveBeenCalledTimes(2);
      expect(mockTranslationQueue.add).toHaveBeenCalledWith('translate-rule', expect.any(Object));
    });

    it('creates a pwa-scoped scenario with higher priority', async () => {
      const result = await service.createScenario(
        {
          name: 'PWA Spec Scenario',
          scopeType: 'pwa',
          scopeValue: SPEC_PWA_ID,
          isActive: true,
          slots: [],
        } as any,
        SPEC_USER_ID,
      );
      expect(result.scopeType).toBe('pwa');
      expect(result.scopeValue).toBe(SPEC_PWA_ID);
      expect(result.priority).toBe(30);
    });

    it('creates a geo-scoped scenario', async () => {
      const result = await service.createScenario(
        {
          name: 'GEO Spec Scenario',
          scopeType: 'geo',
          scopeValue: 'BR',
          isActive: true,
          slots: [],
        } as any,
        SPEC_USER_ID,
      );
      expect(result.scopeType).toBe('geo');
      expect(result.scopeValue).toBe('BR');
      expect(result.priority).toBe(20);
    });
  });

  // ─── getScenarios ──────────────────────────────────────────────────────────

  describe('getScenarios', () => {
    it('returns all scenarios ordered by priority descending', async () => {
      const result = await service.getScenarios();
      expect(Array.isArray(result)).toBe(true);
      expect(result.length).toBeGreaterThanOrEqual(3);

      const priorities = result.map((s: any) => s.priority);
      for (let i = 1; i < priorities.length; i++) {
        expect(priorities[i - 1]).toBeGreaterThanOrEqual(priorities[i]);
      }
    });
  });

  // ─── getScenario ───────────────────────────────────────────────────────────

  describe('getScenario', () => {
    let globalScenarioId: string;

    beforeAll(async () => {
      const all = await service.getScenarios();
      const global = all.find((s: any) => s.name === 'Global Spec Scenario');
      globalScenarioId = global.id;
    });

    it('returns a single scenario with slots and rules', async () => {
      const result = await service.getScenario(globalScenarioId);
      expect(result.id).toBe(globalScenarioId);
      expect(result.slots).toHaveLength(1);
      expect(result.slots[0].rules).toHaveLength(2);
      expect(result.slots[0].rules[0].conditionType).toBe('install_no_reg');
    });

    it('throws when scenario does not exist', async () => {
      await expect(service.getScenario('non-existent-scenario-id')).rejects.toThrow(
        'Scenario with ID non-existent-scenario-id not found',
      );
    });
  });

  // ─── upsertScenario ────────────────────────────────────────────────────────

  describe('upsertScenario', () => {
    let upsertTargetId: string;

    beforeAll(async () => {
      const all = await service.getScenarios();
      const global = all.find((s: any) => s.name === 'Global Spec Scenario');
      upsertTargetId = global.id;
    });

    it('replaces all slots and rules', async () => {
      jest.clearAllMocks();

      const result = await service.upsertScenario(
        upsertTargetId,
        {
          name: 'Global Spec Scenario Updated',
          isActive: true,
          slots: [
            {
              dayOfWeek: 3,
              isActive: true,
              rules: [
                {
                  conditionType: 'dep_exists',
                  timeLocal: '19:00',
                  titleTemplate: 'Welcome back!',
                  bodyTemplate: 'Check out today\'s offers',
                  baseLanguage: 'en',
                  isActive: true,
                },
              ],
            },
            {
              dayOfWeek: 5,
              isActive: true,
              rules: [
                {
                  conditionType: 'install_no_reg',
                  timeLocal: '12:00',
                  titleTemplate: 'Register on {pwa_name}',
                  bodyTemplate: 'Join thousands of winners',
                  baseLanguage: 'en',
                  isActive: true,
                },
              ],
            },
          ],
        } as any,
        SPEC_USER_ID,
      );

      expect(result.name).toBe('Global Spec Scenario Updated');
      expect(result.slots).toHaveLength(2);
      expect(result.slots.map((s: any) => s.dayOfWeek).sort()).toEqual([3, 5]);
    });

    it('queues translations for new rules only', () => {
      expect(mockTranslationQueue.add).toHaveBeenCalledTimes(2);
    });
  });

  // ─── deleteScenario ────────────────────────────────────────────────────────

  describe('deleteScenario', () => {
    it('deletes a scenario and its cascade children', async () => {
      const toDelete = await service.createScenario(
        {
          name: 'Scenario To Delete',
          scopeType: 'global',
          isActive: false,
          slots: [
            {
              dayOfWeek: 0,
              isActive: true,
              rules: [
                {
                  conditionType: 'install_no_reg',
                  timeLocal: '08:00',
                  titleTemplate: 'Goodbye',
                  bodyTemplate: 'Will be deleted',
                  baseLanguage: 'en',
                  isActive: true,
                },
              ],
            },
          ],
        } as any,
        SPEC_USER_ID,
      );

      await service.deleteScenario(toDelete.id);

      const gone = await prisma.pushScenarioSet.findUnique({ where: { id: toDelete.id } });
      expect(gone).toBeNull();

      const slots = await prisma.pushScenarioSlot.findMany({ where: { scenarioSetId: toDelete.id } });
      expect(slots).toHaveLength(0);
    });
  });

  // ─── Full flow: PWA + push scenario + subscriber ───────────────────────────

  describe('Full flow — PWA config → scenario → subscriber', () => {
    it('registers subscriber, creates pwa scenario, verifies config roundtrip', async () => {
      // 1. Get VAPID config (simulates PWA frontend calling before subscription)
      const config = await service.getPushConfig(SPEC_PWA_ID);
      expect(config.vapidPublicKey).toBeTruthy();

      // 2. Frontend registers push subscription
      const sub = makeSub(99);
      await service.registerSubscriber(SPEC_PWA_ID, sub as any);

      // 3. Create a pwa-scoped scenario (buyer creates it in UI)
      const scenario = await service.createScenario(
        {
          name: 'Flow Test Scenario',
          scopeType: 'pwa',
          scopeValue: SPEC_PWA_ID,
          isActive: true,
          slots: [
            {
              dayOfWeek: 0,
              isActive: true,
              rules: [
                {
                  conditionType: 'install_no_reg',
                  timeLocal: '10:00',
                  titleTemplate: 'Install → Reg push for {pwa_name}',
                  bodyTemplate: 'Register now!',
                  baseLanguage: 'en',
                  isActive: true,
                },
                {
                  conditionType: 'reg_no_dep',
                  timeLocal: '10:00',
                  titleTemplate: 'Reg → Dep push',
                  bodyTemplate: 'Make your deposit!',
                  baseLanguage: 'en',
                  isActive: true,
                },
                {
                  conditionType: 'dep_exists',
                  timeLocal: '10:00',
                  titleTemplate: 'Welcome back depositor!',
                  bodyTemplate: 'Check today\'s offers',
                  baseLanguage: 'en',
                  isActive: true,
                },
              ],
            },
          ],
        } as any,
        SPEC_USER_ID,
      );

      expect(scenario.scopeType).toBe('pwa');
      expect(scenario.scopeValue).toBe(SPEC_PWA_ID);
      expect(scenario.priority).toBe(30); // pwa has highest priority

      // 4. Verify all 3 condition rules exist for the sunday slot
      const fetched = await service.getScenario(scenario.id);
      expect(fetched.slots[0].rules).toHaveLength(3);
      const conditions = fetched.slots[0].rules.map((r: any) => r.conditionType).sort();
      expect(conditions).toEqual(['dep_exists', 'install_no_reg', 'reg_no_dep']);

      // 5. Simulate user completing registration
      await service.updateSubscriberState({ pwaAppId: SPEC_PWA_ID, hasRegistration: true } as any);

      // 6. Verify subscriber state updated
      const subscriber = await prisma.pushSubscriber.findFirst({
        where: { endpoint: sub.endpoint },
      });
      expect(subscriber?.hasRegistration).toBe(true);

      // cleanup
      await service.deleteScenario(scenario.id);
      await prisma.pushSubscriber.delete({ where: { endpoint: sub.endpoint } });
    });
  });
});
