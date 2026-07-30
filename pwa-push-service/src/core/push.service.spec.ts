import { Test, TestingModule } from '@nestjs/testing';
import { getQueueToken } from '@nestjs/bullmq';
import { PrismaClient, ScopeType as PrismaScopeType } from '@pwa/prisma';
import { PushService } from './push.service';
import { ScenarioRepository } from './scenario.repository';
import { WebPushService } from './web-push.service';
import { QUEUE_PUSH_EVENT } from './constants';

// ─── Mocks ────────────────────────────────────────────────────────────────────

const mockWebPush = {
  sendNotifications: jest.fn().mockResolvedValue({ successCount: 1, failureCount: 0, unsubscribedCount: 0 }),
};

const mockEventQueue = {
  add: jest.fn().mockResolvedValue({ id: 'mock-job' }),
};

// ─── Seed IDs ─────────────────────────────────────────────────────────────────

const SPEC_CAMPAIGN_ID = 'push-spec-organization-001';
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

const tr = (language: string, isDefault = false) => ({
  language,
  titleTemplate: `Title ${language} {pwa_name}`,
  bodyTemplate: `Body ${language}`,
  isDefault,
});

// ─── Suite ────────────────────────────────────────────────────────────────────

describe('PushService — integration', () => {
  let service: PushService;
  let repo: ScenarioRepository;
  let prisma: PrismaClient;
  let roleId: number;

  beforeAll(async () => {
    prisma = new PrismaClient();

    // Seed: role, user, organization, orgUser, domain, pwaApp
    await prisma.pixelToken.deleteMany({ where: { orgId: SPEC_CAMPAIGN_ID } }).catch(() => {});
    await prisma.pushSubscriber.deleteMany({ where: { pwaAppId: SPEC_PWA_ID } }).catch(() => {});
    await prisma.pwaApp.updateMany({ where: { id: SPEC_PWA_ID }, data: { pushConfigId: null } }).catch(() => {});
    await prisma.pushScenarioSet.deleteMany({ where: { createdBy: SPEC_USER_ID } }).catch(() => {});
    await prisma.pwaApp.deleteMany({ where: { id: SPEC_PWA_ID } }).catch(() => {});
    await prisma.domain.deleteMany({ where: { id: SPEC_DOMAIN_ID } }).catch(() => {});
    await prisma.organizationUser.deleteMany({ where: { orgId: SPEC_CAMPAIGN_ID } }).catch(() => {});
    await prisma.organization.deleteMany({ where: { id: SPEC_CAMPAIGN_ID } }).catch(() => {});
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

    await prisma.organization.create({ data: { id: SPEC_CAMPAIGN_ID, name: 'Push Spec Organization' } });

    await prisma.organizationUser.create({
      data: { userProfileId: SPEC_USER_ID, orgId: SPEC_CAMPAIGN_ID, roleId },
    });

    await prisma.domain.create({
      data: { id: SPEC_DOMAIN_ID, hostname: 'push-spec.example.com' },
    });

    await prisma.pwaApp.create({
      data: {
        id: SPEC_PWA_ID,
        name: 'Push Spec PWA',
        orgId: SPEC_CAMPAIGN_ID,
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
        { provide: getQueueToken(QUEUE_PUSH_EVENT), useValue: mockEventQueue },
      ],
    }).compile();

    service = module.get(PushService);
    repo = module.get(ScenarioRepository);
  });

  afterAll(async () => {
    await prisma.pushSendLog.deleteMany({ where: { pwaAppId: SPEC_PWA_ID } }).catch(() => {});
    await prisma.pushSubscriber.deleteMany({ where: { pwaAppId: SPEC_PWA_ID } }).catch(() => {});
    await prisma.pwaApp.updateMany({ where: { id: SPEC_PWA_ID }, data: { pushConfigId: null } }).catch(() => {});
    await prisma.pushScenarioSet.deleteMany({ where: { createdBy: SPEC_USER_ID } }).catch(() => {});
    await prisma.pwaApp.deleteMany({ where: { id: SPEC_PWA_ID } }).catch(() => {});
    await prisma.domain.deleteMany({ where: { id: SPEC_DOMAIN_ID } }).catch(() => {});
    await prisma.organizationUser.deleteMany({ where: { orgId: SPEC_CAMPAIGN_ID } }).catch(() => {});
    await prisma.organization.deleteMany({ where: { id: SPEC_CAMPAIGN_ID } }).catch(() => {});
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

  // ─── createScenario (daily) ──────────────────────────────────────────────────

  describe('createScenario', () => {
    it('creates a daily scenario with slots, rules and per-push translations', async () => {
      const result = await service.createScenario(
        {
          name: 'Daily Spec Scenario',
          scheduleEnabled: true,
          eventEnabled: false,
          isActive: true,
          slots: [
            {
              dayOfWeek: 1,
              isActive: true,
              rules: [
                {
                  conditionType: 'install_no_reg',
                  timeLocal: '09:00',
                  isActive: true,
                  translations: [tr('en', true), tr('es')],
                },
                {
                  conditionType: 'reg_no_dep',
                  timeLocal: '09:00',
                  isActive: true,
                  translations: [tr('en', true)],
                },
              ],
            },
          ],
        } as any,
        SPEC_USER_ID,
      );

      expect(result.id).toBeDefined();
      expect(result.name).toBe('Daily Spec Scenario');
      expect(result.scheduleEnabled).toBe(true);
      expect(result.eventEnabled).toBe(false);
      expect(result.slots).toHaveLength(1);
      expect(result.slots[0].rules).toHaveLength(2);
      const firstRule = result.slots[0].rules[0];
      // Legacy `translations` input becomes a single weight-100 variant.
      expect(firstRule.variants).toHaveLength(1);
      expect(firstRule.variants[0].weight).toBe(100);
      expect(firstRule.variants[0].translations).toHaveLength(2);
      expect(
        firstRule.variants[0].translations.some((t: any) => t.isDefault),
      ).toBe(true);
    });

    it('creates a split-push rule from several weighted variants', async () => {
      const result = await service.createScenario(
        {
          name: 'Split Spec Scenario',
          scheduleEnabled: true,
          eventEnabled: false,
          isActive: true,
          slots: [
            {
              dayOfWeek: 0,
              isActive: true,
              rules: [
                {
                  conditionType: 'install_no_reg',
                  timeLocal: '17:50',
                  isActive: true,
                  variants: [
                    { weight: 43, translations: [tr('en', true)] },
                    { weight: 57, translations: [tr('en', true)] },
                  ],
                },
              ],
            },
          ],
        } as any,
        SPEC_USER_ID,
      );

      const rule = result.slots[0].rules[0];
      expect(rule.variants).toHaveLength(2);
      expect(rule.variants.map((v: any) => v.weight).sort()).toEqual([43, 57]);
      expect(rule.variants[0].translations).toHaveLength(1);
    });

    it('defaults the first translation when none is flagged', async () => {
      const result = await service.createScenario(
        {
          name: 'Daily Default Spec',
          scheduleEnabled: true,
          eventEnabled: false,
          isActive: true,
          slots: [
            {
              dayOfWeek: 2,
              isActive: true,
              rules: [
                {
                  conditionType: 'install_no_reg',
                  timeLocal: '10:00',
                  isActive: true,
                  translations: [tr('en'), tr('es')],
                },
              ],
            },
          ],
        } as any,
        SPEC_USER_ID,
      );

      const rule = result.slots[0].rules[0];
      const defaults = rule.variants[0].translations.filter(
        (t: any) => t.isDefault,
      );
      expect(defaults).toHaveLength(1);
      expect(defaults[0].language).toBe('en');
    });
  });

  // ─── createScenario (event) ──────────────────────────────────────────────────

  describe('createScenario — event', () => {
    it('creates an event scenario with triggers and translations', async () => {
      const result = await service.createScenario(
        {
          name: 'Event Spec Scenario',
          scheduleEnabled: false,
          eventEnabled: true,
          isActive: true,
          triggers: [
            {
              conditionType: 'install_no_reg',
              delayMinutes: 5,
              isActive: true,
              translations: [tr('en', true), tr('pt')],
            },
          ],
        } as any,
        SPEC_USER_ID,
      );

      expect(result.scheduleEnabled).toBe(false);
      expect(result.eventEnabled).toBe(true);
      expect(result.triggers).toHaveLength(1);
      expect(result.triggers[0].delayMinutes).toBe(5);
      expect(result.triggers[0].variants).toHaveLength(1);
      expect(result.triggers[0].variants[0].translations).toHaveLength(2);
    });
  });

  // ─── event scheduling ─────────────────────────────────────────────────────────

  describe('event scheduling', () => {
    it('schedules triggers when a subscriber state change matches an event config', async () => {
      const eventSet = await service.createScenario(
        {
          name: 'Assignable Event Scenario',
          scheduleEnabled: false,
          eventEnabled: true,
          isActive: true,
          triggers: [
            {
              conditionType: 'reg_no_dep',
              delayMinutes: 10,
              isActive: true,
              translations: [tr('en', true)],
            },
          ],
        } as any,
        SPEC_USER_ID,
      );

      // The PWA selects its push config via pwaApp.pushConfigId (set on create/update).
      await prisma.pwaApp.update({
        where: { id: SPEC_PWA_ID },
        data: { pushConfigId: eventSet.id },
      });

      jest.clearAllMocks();
      await service.updateSubscriberState({ pwaAppId: SPEC_PWA_ID, hasRegistration: true } as any);

      expect(mockEventQueue.add).toHaveBeenCalledTimes(1);
      const [, payload, opts] = mockEventQueue.add.mock.calls[0];
      expect(payload.conditionType).toBe('reg_no_dep');
      expect(opts.delay).toBe(10 * 60_000);

      await prisma.pwaApp.update({
        where: { id: SPEC_PWA_ID },
        data: { pushConfigId: null },
      });
    });
  });

  // ─── dual-mode scenario (schedule + event simultaneously) ────────────────────

  describe('dual-mode scenario', () => {
    it('is found by getPwaScenarioSet under both "schedule" and "event" modes', async () => {
      const dualSet = await service.createScenario(
        {
          name: 'Dual Mode Spec Scenario',
          scheduleEnabled: true,
          eventEnabled: true,
          isActive: true,
          slots: [
            {
              dayOfWeek: 4,
              isActive: true,
              rules: [
                {
                  conditionType: 'install_no_reg',
                  timeLocal: '11:00',
                  isActive: true,
                  translations: [tr('en', true)],
                },
              ],
            },
          ],
          triggers: [
            {
              conditionType: 'dep_exists',
              delayMinutes: 15,
              isActive: true,
              translations: [tr('en', true)],
            },
          ],
        } as any,
        SPEC_USER_ID,
      );

      await prisma.pwaApp.update({
        where: { id: SPEC_PWA_ID },
        data: { pushConfigId: dualSet.id },
      });

      const scheduleView = await repo.getPwaScenarioSet(SPEC_PWA_ID, 'schedule');
      const eventView = await repo.getPwaScenarioSet(SPEC_PWA_ID, 'event');

      expect(scheduleView).not.toBeNull();
      expect(eventView).not.toBeNull();
      expect(scheduleView?.id).toBe(dualSet.id);
      expect(eventView?.id).toBe(dualSet.id);

      await prisma.pwaApp.update({
        where: { id: SPEC_PWA_ID },
        data: { pushConfigId: null },
      });
    });
  });

  // ─── getScenarios / getScenario ───────────────────────────────────────────────

  describe('getScenarios', () => {
    it('returns all scenarios', async () => {
      const result = await service.getScenarios();
      expect(Array.isArray(result)).toBe(true);
      expect(result.length).toBeGreaterThanOrEqual(3);
    });
  });

  describe('getScenario', () => {
    let dailyId: string;

    beforeAll(async () => {
      const all = await service.getScenarios();
      dailyId = all.find((s: any) => s.name === 'Daily Spec Scenario').id;
    });

    it('returns a single scenario with slots, rules and translations', async () => {
      const result = await service.getScenario(dailyId);
      expect(result.id).toBe(dailyId);
      expect(result.slots).toHaveLength(1);
      expect(result.slots[0].rules).toHaveLength(2);
      expect(result.slots[0].rules[0].conditionType).toBe('install_no_reg');
      expect(result.slots[0].rules[0].translations.length).toBeGreaterThanOrEqual(1);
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
      upsertTargetId = all.find((s: any) => s.name === 'Daily Spec Scenario').id;
    });

    it('replaces all slots and rules', async () => {
      const result = await service.upsertScenario(
        upsertTargetId,
        {
          name: 'Daily Spec Scenario Updated',
          scheduleEnabled: true,
          eventEnabled: false,
          isActive: true,
          slots: [
            {
              dayOfWeek: 3,
              isActive: true,
              rules: [
                {
                  conditionType: 'dep_exists',
                  timeLocal: '19:00',
                  isActive: true,
                  translations: [tr('en', true)],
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
                  isActive: true,
                  translations: [tr('en', true)],
                },
              ],
            },
          ],
        } as any,
        SPEC_USER_ID,
      );

      expect(result.name).toBe('Daily Spec Scenario Updated');
      expect(result.slots).toHaveLength(2);
      expect(result.slots.map((s: any) => s.dayOfWeek).sort()).toEqual([3, 5]);
    });
  });

  // ─── deleteScenario ────────────────────────────────────────────────────────

  describe('deleteScenario', () => {
    it('deletes a scenario and its cascade children', async () => {
      const toDelete = await service.createScenario(
        {
          name: 'Scenario To Delete',
          scheduleEnabled: true,
          eventEnabled: false,
          isActive: false,
          slots: [
            {
              dayOfWeek: 0,
              isActive: true,
              rules: [
                {
                  conditionType: 'install_no_reg',
                  timeLocal: '08:00',
                  isActive: true,
                  translations: [tr('en', true)],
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
});
