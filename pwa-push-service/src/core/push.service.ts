import { Injectable, Logger } from '@nestjs/common';
import { InjectQueue } from '@nestjs/bullmq';
import { Queue } from 'bullmq';
import { PushValidatorService } from './validator.service';
import { WebPushService } from './web-push.service';
import { PrismaClient } from '@prisma/client';
import { QUEUE_CAMPAIGN_RESOLVER } from './constants';

@Injectable()
export class PushService {
  private prisma: PrismaClient;
  private logger = new Logger(PushService.name);

  constructor(
    private readonly validator: PushValidatorService,
    private readonly webPushService: WebPushService,
    @InjectQueue(QUEUE_CAMPAIGN_RESOLVER) private readonly resolverQueue: Queue,
  ) {
    this.prisma = new PrismaClient();
  }

  async getPushConfig(pwaAppId: string) {
    const app = await this.prisma.pwaApp.findUnique({
      where: { id: pwaAppId },
      select: { pushConfig: { select: { vapidPublicKey: true } } },
    });
    if (!app?.pushConfig?.vapidPublicKey) {
      throw new Error('VAPID not configured for this PWA');
    }
    return { vapidPublicKey: app.pushConfig.vapidPublicKey };
  }

  async registerSubscriber(data: {
    endpoint: string;
    pwaAppId: string;
    p256dh: string;
    authKey: string;
    lang?: string;
    timezone?: string;
  }) {
    this.logger.log(`Registering Web Push subscriber for app ${data.pwaAppId}`);
    try {
      await this.prisma.pushSubscriber.upsert({
        where: {
          endpoint_pwaAppId: {
            endpoint: data.endpoint,
            pwaAppId: data.pwaAppId,
          },
        },
        update: {
          p256dh: data.p256dh,
          authKey: data.authKey,
          lang: data.lang,
          timezone: data.timezone,
          lastSeenAt: new Date(),
          isActive: true,
        },
        create: {
          endpoint: data.endpoint,
          pwaAppId: data.pwaAppId,
          p256dh: data.p256dh,
          authKey: data.authKey,
          lang: data.lang,
          timezone: data.timezone,
          lastSeenAt: new Date(),
        },
      });
      return { success: true };
    } catch (e) {
      this.logger.error('Failed to register subscriber:', e);
      return { success: false };
    }
  }

  async trackPushEvent(data: { campaignId: string; eventType: string }) {
    const today = new Date();
    today.setUTCHours(0, 0, 0, 0);

    const updateQuery: any = {};
    if (data.eventType === 'delivered') updateQuery['delivered'] = { increment: 1 };
    if (data.eventType === 'opened') updateQuery['opened'] = { increment: 1 };
    if (data.eventType === 'clicked') updateQuery['clicked'] = { increment: 1 };
    if (data.eventType === 'dismissed') updateQuery['dismissed'] = { increment: 1 };
    if (data.eventType === 'converted') updateQuery['conversions'] = { increment: 1 };

    await this.prisma.pushAnalytics.upsert({
      where: {
        campaignId_date: {
          campaignId: data.campaignId,
          date: today,
        },
      },
      update: updateQuery,
      create: {
        campaignId: data.campaignId,
        date: today,
        sent: data.eventType === 'sent' ? 1 : 0,
        delivered: data.eventType === 'delivered' ? 1 : 0,
        opened: data.eventType === 'opened' ? 1 : 0,
        clicked: data.eventType === 'clicked' ? 1 : 0,
        dismissed: data.eventType === 'dismissed' ? 1 : 0,
        conversions: data.eventType === 'converted' ? 1 : 0,
      },
    });
    return { success: true };
  }

  async runCampaignDispatch(data: { campaignId: string }) {
    this.logger.log(`Running campaign dispatch: ${data.campaignId}`);
    this.validator.validateCampaign(data);

    const campaign = await this.prisma.pushCampaign.findUnique({
      where: { id: data.campaignId },
      select: { id: true, pwaAppId: true, dailyFrequencyLimit: true },
    });

    if (!campaign) {
      throw new Error(`Campaign ${data.campaignId} not found`);
    }

    await this.resolverQueue.add('resolve-audience', {
      campaignId: campaign.id,
      pwaAppId: campaign.pwaAppId,
      dailyFrequencyLimit: campaign.dailyFrequencyLimit,
    });

    await this.prisma.pushCampaign.update({
      where: { id: campaign.id },
      data: { status: 'active' },
    });

    return { success: true };
  }

  async testBroadcast(data: { pwaAppId: string; title: string; body: string; deeplink?: string }) {
    this.logger.log(`Test broadcast for app ${data.pwaAppId}`);

    const subscribers = await this.prisma.pushSubscriber.findMany({
      where: { pwaAppId: data.pwaAppId, isActive: true },
      select: { endpoint: true, p256dh: true, authKey: true },
    });

    if (subscribers.length === 0) {
      return { sent: 0, failed: 0 };
    }

    const subscriptions = subscribers.map((s) => ({
      endpoint: s.endpoint,
      keys: { p256dh: s.p256dh, auth: s.authKey },
    }));

    const result = await this.webPushService.sendNotifications(
      data.pwaAppId,
      subscriptions,
      {
        title: data.title,
        body: data.body,
        deeplink: data.deeplink,
        campaignId: 'test',
      },
    );

    return { sent: result.successCount, failed: result.failureCount };
  }
}
