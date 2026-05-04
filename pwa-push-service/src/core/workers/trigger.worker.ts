import { Processor, WorkerHost, InjectQueue } from '@nestjs/bullmq';
import { Job, Queue } from 'bullmq';
import { Injectable, Logger } from '@nestjs/common';
import { PrismaClient } from '@prisma/client';
import { QUEUE_TRIGGER_EVENTS, QUEUE_PUSH_DELIVERY } from '../constants';

@Processor(QUEUE_TRIGGER_EVENTS)
@Injectable()
export class TriggerWorker extends WorkerHost {
  private readonly logger = new Logger(TriggerWorker.name);
  private prisma = new PrismaClient();

  constructor(
    @InjectQueue(QUEUE_PUSH_DELIVERY) private deliveryQueue: Queue,
  ) {
    super();
  }

  async process(job: Job<any>) {
    const { eventType, pwaAppId, endpoint } = job.data;
    this.logger.log(`Trigger event ${eventType} received for app ${pwaAppId}`);

    const triggerCampaigns = await this.prisma.pushTrigger.findMany({
      where: {
        eventName: eventType,
        campaign: {
          pwaAppId: pwaAppId,
          status: 'active',
        }
      },
      include: {
        campaign: {
          include: { contents: true }
        }
      }
    });

    if (triggerCampaigns.length === 0) return;

    const subscriber = endpoint
      ? await this.prisma.pushSubscriber.findUnique({
          where: { endpoint_pwaAppId: { endpoint, pwaAppId } },
        })
      : null;

    if (!subscriber || !subscriber.isActive) return;

    for (const trigger of triggerCampaigns) {
      const content = trigger.campaign.contents.find(c => c.locale === subscriber.locale)
                   || trigger.campaign.contents[0];

      await this.deliveryQueue.add(
        'deliver-trigger-multicast',
        {
          campaignId: trigger.campaignId,
          pwaAppId,
          subscriptions: [{
            endpoint: subscriber.endpoint,
            keys: { p256dh: subscriber.p256dh, auth: subscriber.authKey },
          }],
          userIds: [subscriber.id],
          dailyFrequencyLimit: trigger.campaign.dailyFrequencyLimit,
          content: {
            title: content?.title,
            body: content?.body,
            deeplink: content?.deeplink,
          }
        },
        { delay: trigger.delayMinutes * 60 * 1000 }
      );
    }
  }
}
