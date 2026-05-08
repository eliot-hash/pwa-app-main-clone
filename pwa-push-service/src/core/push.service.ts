import { Injectable, Logger } from '@nestjs/common';
import { InjectQueue } from '@nestjs/bullmq';
import { Queue } from 'bullmq';
import { PrismaClient } from '@prisma/client';
import { WebPushService } from './web-push.service';
import { ScenarioRepository } from './scenario.repository';
import { QUEUE_PUSH_TRANSLATION } from './constants';
import {
  RegisterSubscriberDto,
  TestBroadcastDto,
  TrackPushEventDto,
  UpdateSubscriberStateDto,
  CreateScenarioSetDto,
  UpdateScenarioSetDto,
  CreateScenarioSlotDto,
  UpdateScenarioSlotDto,
  CreateScenarioRuleDto,
  UpdateScenarioRuleDto,
} from '../../../pwa-shared/src';

@Injectable()
export class PushService {
  private prisma = new PrismaClient();
  private logger = new Logger(PushService.name);

  constructor(
    private readonly webPushService: WebPushService,
    private readonly repo: ScenarioRepository,
    @InjectQueue(QUEUE_PUSH_TRANSLATION) private readonly translationQueue: Queue,
  ) {}

  async getPushConfig(pwaAppId: string) {
    const app = await this.prisma.pwaApp.findUnique({
      where: { id: pwaAppId },
      select: { vapidPublicKey: true },
    });
    if (!app?.vapidPublicKey) throw new Error('VAPID not configured for this PWA');
    return { vapidPublicKey: app.vapidPublicKey };
  }

  async registerSubscriber(data: RegisterSubscriberDto) {
    try {
      await this.prisma.pushSubscriber.upsert({
        where: { endpoint: data.endpoint },
        update: {
          sessionId: data.sessionId,
          pwaAppId: data.pwaAppId,
          p256dh: data.p256dh,
          authKey: data.authKey,
          geo: data.geo,
          lang: data.lang,
          timezone: data.timezone,
          lastSeenAt: new Date(),
          isActive: true,
          isPushEnabled: true,
        },
        create: {
          sessionId: data.sessionId,
          pwaAppId: data.pwaAppId,
          endpoint: data.endpoint,
          p256dh: data.p256dh,
          authKey: data.authKey,
          geo: data.geo,
          lang: data.lang,
          timezone: data.timezone,
        },
      });
      return { success: true };
    } catch (e) {
      this.logger.error('Failed to register subscriber:', e);
      return { success: false };
    }
  }

  async updateSubscriberState(data: UpdateSubscriberStateDto) {
    const update: any = { lastEventAt: new Date() };
    if (data.hasInstall !== undefined) update.hasInstall = data.hasInstall;
    if (data.hasRegistration !== undefined) update.hasRegistration = data.hasRegistration;
    if (data.hasDeposit !== undefined) update.hasDeposit = data.hasDeposit;
    await this.prisma.pushSubscriber.updateMany({
      where: { sessionId: data.sessionId, pwaAppId: data.pwaAppId },
      data: update,
    });
    return { success: true };
  }

  async trackPushEvent(data: TrackPushEventDto) {
    const update: any = {};
    if (data.eventType === 'opened') update.openAt = new Date();
    if (data.eventType === 'clicked') update.clickAt = new Date();
    if (data.eventType === 'converted') {
      update.conversionAt = new Date();
      update.conversionType = 'conversion';
    }
    await this.repo.updateSendLog(data.sendLogId, update);
    return { success: true };
  }

  async testBroadcast(data: TestBroadcastDto) {
    const subs = await this.prisma.pushSubscriber.findMany({
      where: { pwaAppId: data.pwaAppId, isActive: true, isPushEnabled: true },
      take: 100,
    });
    if (!subs.length) return { successCount: 0, failureCount: 0 };
    const subscriptions = subs.map((s) => ({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.authKey } }));
    return this.webPushService.sendNotifications(data.pwaAppId, subscriptions, {
      title: data.title,
      body: data.body,
      deeplink: data.deeplink,
    });
  }

  async getScenarios() { return this.repo.getAllSets(); }
  async getScenario(id: string) { return this.repo.getSetById(id); }
  async createScenario(dto: CreateScenarioSetDto, userId: string) { return this.repo.createSet(dto, userId); }
  async updateScenario(id: string, dto: UpdateScenarioSetDto, userId: string) { return this.repo.updateSet(id, dto, userId); }
  async deleteScenario(id: string) { return this.repo.deleteSet(id); }

  async createSlot(setId: string, dto: CreateScenarioSlotDto) {
    const slot = await this.repo.createSlot(setId, dto);
    for (const rule of slot.rules) {
      await this.translationQueue.add('translate-rule', { ruleId: rule.id });
    }
    return slot;
  }

  async updateSlot(slotId: string, dto: UpdateScenarioSlotDto) { return this.repo.updateSlot(slotId, dto); }
  async deleteSlot(slotId: string) { return this.repo.deleteSlot(slotId); }

  async createItem(setId: string, dto: {
    dayOfWeek: number; timeLocal: string; isActive?: boolean;
    conditionType: string; titleTemplate: string; bodyTemplate: string; baseLanguage?: string;
  }) {
    const slot = await this.repo.createItem(setId, dto);
    for (const rule of slot.rules) {
      await this.translationQueue.add('translate-rule', { ruleId: rule.id });
    }
    return slot;
  }

  async updateItem(slotId: string, dto: {
    timeLocal?: string; isActive?: boolean;
    conditionType?: string; titleTemplate?: string; bodyTemplate?: string; baseLanguage?: string;
  }) {
    const slot = await this.repo.updateItem(slotId, dto);
    const ruleId = (slot as any).rules?.[0]?.id;
    if (ruleId && (dto.titleTemplate || dto.bodyTemplate)) {
      await this.translationQueue.add('translate-rule', { ruleId });
    }
    return slot;
  }

  async copyDayToAll(setId: string, fromDay: number) {
    const { ruleIds } = await this.repo.copyDayToAll(setId, fromDay);
    for (const ruleId of ruleIds) {
      await this.translationQueue.add('translate-rule', { ruleId });
    }
    return { success: true };
  }

  async upsertRule(slotId: string, dto: CreateScenarioRuleDto) {
    const rule = await this.repo.upsertRule(slotId, dto);
    await this.translationQueue.add('translate-rule', { ruleId: rule.id });
    return rule;
  }

  async updateRule(ruleId: string, dto: UpdateScenarioRuleDto) {
    const rule = await this.repo.updateRule(ruleId, dto);
    if (dto.titleTemplate || dto.bodyTemplate) {
      await this.translationQueue.add('translate-rule', { ruleId: rule.id });
    }
    return rule;
  }

  async deleteRule(ruleId: string) { return this.repo.deleteRule(ruleId); }
}
