import { Processor, WorkerHost } from '@nestjs/bullmq';
import { Job } from 'bullmq';
import { Injectable, Logger } from '@nestjs/common';
import { PrismaClient } from '@prisma/client';
import { InjectQueue } from '@nestjs/bullmq';
import { Queue } from 'bullmq';
import { QUEUE_PUSH_EVENT, QUEUE_PUSH_DELIVERY, DAILY_PUSH_LIMIT } from '../constants';
import { PushEventJobPayload, ScenarioDeliveryPayload } from '../../../../pwa-shared/src';
import { ScenarioRepository } from '../scenario.repository';
import { pickTranslation } from '../i18n';
import { pickWeighted } from '../../../../pwa-shared/src';

/**
 * Fires one event trigger after its delay: fans out to every active subscriber
 * of the PWA whose CURRENT condition still matches the trigger (re-evaluated
 * here so a user who converted during the delay is skipped).
 */
@Processor(QUEUE_PUSH_EVENT)
@Injectable()
export class EventWorker extends WorkerHost {
  private readonly logger = new Logger(EventWorker.name);
  private prisma = new PrismaClient();

  constructor(
    private readonly repo: ScenarioRepository,
    @InjectQueue(QUEUE_PUSH_DELIVERY) private deliveryQueue: Queue,
  ) {
    super();
  }

  async process(job: Job<PushEventJobPayload>) {
    const { pwaAppId, triggerId, conditionType } = job.data;

    const trigger = await this.prisma.pushScenarioTrigger.findUnique({
      where: { id: triggerId },
      include: {
        variants: {
          include: { translations: true },
          orderBy: { id: 'asc' },
        },
        scenarioSet: { select: { id: true, isActive: true } },
      },
    });
    if (!trigger || !trigger.isActive || !trigger.scenarioSet?.isActive) return;
    if (trigger.conditionType !== conditionType) return;

    const pwaApp = await this.prisma.pwaApp.findUnique({
      where: { id: pwaAppId },
      select: { name: true, destinationUrl: true, productUrl: true },
    });

    const subs = await this.prisma.pushSubscriber.findMany({
      where: { pwaAppId, isActive: true, isPushEnabled: true },
    });

    const now = new Date();

    for (const sub of subs) {
      if (this.resolveCondition(sub) !== conditionType) continue;

      const count = await this.repo.getDailyLogCount(sub.id, now);
      if (count >= DAILY_PUSH_LIMIT) continue;

      // Split push: deterministic weighted branch per subscriber (same math as
      // the PWA push split, keyed by endpoint).
      const variant = pickWeighted(sub.endpoint, trigger.variants);
      if (!variant) continue;

      const translation = pickTranslation(variant.translations, sub.lang);
      if (!translation) continue;

      const title = translation.titleTemplate.replace(/{pwa_name}/g, pwaApp?.name || '');
      const body = translation.bodyTemplate.replace(/{pwa_name}/g, pwaApp?.name || '');
      const deeplink = !sub.hasRegistration
        ? (pwaApp?.destinationUrl || '')
        : (pwaApp?.productUrl || '');

      const log = await this.repo.createSendLog({
        subscriberId: sub.id,
        scenarioSetId: trigger.scenarioSetId,
        triggerId: trigger.id,
        triggerVariantId: variant.id,
        pwaAppId,
        geo: sub.geo ?? undefined,
        language: translation.language,
        conditionType,
        scheduledForUtc: now,
      });

      const payload: ScenarioDeliveryPayload = {
        subscriberId: sub.id,
        pwaAppId,
        endpoint: sub.endpoint,
        p256dh: sub.p256dh,
        authKey: sub.authKey,
        scenarioSetId: trigger.scenarioSetId,
        triggerId: trigger.id,
        triggerVariantId: variant.id,
        conditionType,
        title,
        body,
        lang: translation.language,
        geo: sub.geo ?? undefined,
        scheduledForUtc: now.toISOString(),
        deeplink,
        sendLogId: log.id,
      };

      await this.deliveryQueue.add('deliver', payload, {
        removeOnComplete: 500,
        removeOnFail: 100,
      });
    }
  }

  private resolveCondition(sub: {
    hasInstall: boolean;
    hasRegistration: boolean;
    hasDeposit: boolean;
  }): string | null {
    if (!sub.hasInstall) return null;
    if (sub.hasInstall && !sub.hasRegistration) return 'install_no_reg';
    if (sub.hasRegistration && !sub.hasDeposit) return 'reg_no_dep';
    if (sub.hasDeposit) return 'dep_exists';
    return null;
  }
}
