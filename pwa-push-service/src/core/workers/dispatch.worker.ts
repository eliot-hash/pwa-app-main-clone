import { Processor, WorkerHost } from '@nestjs/bullmq';
import { Job } from 'bullmq';
import { Injectable, Logger } from '@nestjs/common';
import { PrismaClient } from '@prisma/client';
import { InjectQueue } from '@nestjs/bullmq';
import { Queue } from 'bullmq';
import { QUEUE_SCENARIO_DISPATCH, QUEUE_PUSH_DELIVERY, DAILY_PUSH_LIMIT } from '../constants';
import { DispatchJobPayload, ScenarioDeliveryPayload } from '../../../../pwa-shared/src';
import { ScenarioRepository } from '../scenario.repository';

@Processor(QUEUE_SCENARIO_DISPATCH)
@Injectable()
export class DispatchWorker extends WorkerHost {
  private readonly logger = new Logger(DispatchWorker.name);
  private prisma = new PrismaClient();

  constructor(
    private readonly repo: ScenarioRepository,
    @InjectQueue(QUEUE_PUSH_DELIVERY) private deliveryQueue: Queue,
  ) {
    super();
  }

  async process(job: Job<DispatchJobPayload>) {
    const { subscriber, scheduledForUtc, dayOfWeek, timeLocal } = job.data;

    // Check daily limit
    const count = await this.repo.getDailyLogCount(subscriber.subscriberId, new Date(scheduledForUtc));
    if (count >= DAILY_PUSH_LIMIT) return;

    // Load all active scenario sets ordered by priority desc
    const sets = await this.repo.getActiveSetsForScheduler();

    // Find the highest-priority set that applies to this subscriber
    const matchedSet = this.resolveSet(sets, subscriber.pwaAppId, subscriber.geo);
    if (!matchedSet) return;

    // Find a slot matching day
    const slot = matchedSet.slots.find(
      (s: any) => s.dayOfWeek === dayOfWeek && s.isActive,
    );
    if (!slot || !slot.rules.length) return;

    // Determine user condition
    const condition = this.resolveCondition(subscriber);
    if (!condition) return;

    // Find rule matching condition AND timeLocal
    const rule = slot.rules.find(
      (r: any) => r.conditionType === condition && r.timeLocal === timeLocal && r.isActive,
    );
    if (!rule) return;

    // Get translation
    const lang = subscriber.lang || 'en';
    const translation = await this.repo.getTranslation(rule.id, lang);
    const title = translation?.translatedTitle || rule.titleTemplate;
    const body = translation?.translatedBody || rule.bodyTemplate;

    // Interpolate {pwa_name}
    const pwaApp = await this.prisma.pwaApp.findUnique({
      where: { id: subscriber.pwaAppId },
      select: { name: true, destinationUrl: true, productUrl: true },
    });
    const resolvedTitle = title.replace(/{pwa_name}/g, pwaApp?.name || '');
    const resolvedBody = body.replace(/{pwa_name}/g, pwaApp?.name || '');

    // Deeplink: no reg → destinationUrl, else → productUrl
    const deeplink = !subscriber.hasRegistration
      ? (pwaApp?.destinationUrl || '')
      : (pwaApp?.productUrl || '');

    // Create send log
    const log = await this.repo.createSendLog({
      subscriberId: subscriber.subscriberId,
      scenarioSetId: matchedSet.id,
      slotId: slot.id,
      ruleId: rule.id,
      pwaAppId: subscriber.pwaAppId,
      geo: subscriber.geo,
      language: lang,
      conditionType: condition,
      scheduledForUtc: new Date(scheduledForUtc),
    });

    const payload: ScenarioDeliveryPayload = {
      subscriberId: subscriber.subscriberId,
      sessionId: subscriber.sessionId,
      pwaAppId: subscriber.pwaAppId,
      endpoint: subscriber.endpoint,
      p256dh: subscriber.p256dh,
      authKey: subscriber.authKey,
      scenarioSetId: matchedSet.id,
      slotId: slot.id,
      ruleId: rule.id,
      conditionType: condition,
      title: resolvedTitle,
      body: resolvedBody,
      lang,
      geo: subscriber.geo,
      scheduledForUtc,
      deeplink,
      sendLogId: log.id,
    } as any;

    await this.deliveryQueue.add('deliver', payload, {
      removeOnComplete: 500,
      removeOnFail: 100,
    });
  }

  private resolveSet(sets: any[], pwaAppId: string, geo?: string | null) {
    // Priority: pwa > geo > global
    const pwaSet = sets.find((s) => s.scopeType === 'pwa' && s.scopeValue === pwaAppId);
    if (pwaSet) return pwaSet;
    const geoSet = sets.find((s) => s.scopeType === 'geo' && s.scopeValue === geo);
    if (geoSet) return geoSet;
    return sets.find((s) => s.scopeType === 'global') || null;
  }

  private resolveCondition(sub: DispatchJobPayload['subscriber']): string | null {
    if (!sub.hasInstall) return null;
    if (sub.hasInstall && !sub.hasRegistration) return 'install_no_reg';
    if (sub.hasRegistration && !sub.hasDeposit) return 'reg_no_dep';
    if (sub.hasDeposit) return 'dep_exists';
    return null;
  }
}
