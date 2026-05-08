import { Processor, WorkerHost } from '@nestjs/bullmq';
import { Job, Queue } from 'bullmq';
import { Injectable, Logger } from '@nestjs/common';
import { PrismaClient } from '@prisma/client';
import { InjectQueue } from '@nestjs/bullmq';
import { QUEUE_CAMPAIGN_RESOLVER, QUEUE_PUSH_DELIVERY } from '../constants';
import { SegmentFilteringEngine } from '../segment-engine.service';
import { ResolverJobPayload, DeliveryJobPayload } from '../../../../pwa-shared/src';

@Processor(QUEUE_CAMPAIGN_RESOLVER)
@Injectable()
export class ResolverWorker extends WorkerHost {
  private readonly logger = new Logger(ResolverWorker.name);
  private prisma = new PrismaClient();

  constructor(
    @InjectQueue(QUEUE_PUSH_DELIVERY) private deliveryQueue: Queue<DeliveryJobPayload>,
    private segmentEngine: SegmentFilteringEngine,
  ) {
    super();
  }

  // Pre-calculate which timezones are currently in quiet hours
  private calculateQuietTimezones(): string[] {
    const quietZones: string[] = [];
    const currentUtcHour = new Date().getUTCHours();

    // Standard string offsets usually range from -12 to +14 or names. 
    // Assuming timezone stores numeric offset string e.g. "+03:00" or "-05:00"
    for (let i = -12; i <= 14; i++) {
        let localHour = currentUtcHour + i;
        if (localHour < 0) localHour += 24;
        if (localHour >= 24) localHour -= 24;

        if (localHour >= 22 || localHour < 8) {
            // Format to match whatever convention we use in the DB
            const sign = i >= 0 ? '+' : '-';
            const abs = Math.abs(i);
            const formatted = `${sign}${abs < 10 ? '0' : ''}${abs}:00`;
            quietZones.push(formatted);
        }
    }
    return quietZones;
  }

  async process(job: Job<ResolverJobPayload>) {
    const { campaignId, pwaAppId } = job.data;
    this.logger.log(`Starting resolver for campaign ${campaignId}`);

    const campaign = await this.prisma.pushCampaign.findUnique({
      where: { id: campaignId },
      include: { segments: true, contents: true }
    });

    if (!campaign) {
      this.logger.error(`Campaign ${campaignId} not found`);
      return;
    }

    // Determine segments query filter
    const baseQuery = await this.segmentEngine.buildSubscriberQuery(pwaAppId, campaign.segments);

    // Apply strict Global Quiet Hours Filter at database level!
    const quietTimezones = this.calculateQuietTimezones();

    const whereFilter: any = {
      ...baseQuery,
      isActive: true,
      timezone: {
        notIn: quietTimezones
      }
    };

    let cursor = campaign.lastCursorId;
    let hasMore = true;
    const batchSize = 1500; // Query chunk size (can be larger than delivery limit)

    while (hasMore) {
      // Prism Cursor Query
      const queryParams: any = {
        where: whereFilter,
        take: batchSize,
        orderBy: { id: 'asc' },
      };

      if (cursor) {
        queryParams.cursor = { id: cursor };
        queryParams.skip = 1; // Skip the cursor itself
      }

      const subscribers = await this.prisma.pushSubscriber.findMany(queryParams);

      if (subscribers.length === 0) {
        hasMore = false;
        break;
      }

      // Group by Language AND Timezone to guarantee homogeneous delivery limits!
      const groupedData = new Map<string, typeof subscribers>();
      for (const sub of subscribers) {
        const key = `${sub.locale || 'en'}_${sub.timezone || '+00:00'}`;
        if (!groupedData.has(key)) {
          groupedData.set(key, []);
        }
        groupedData.get(key)!.push(sub);
      }

      // Dispatch to push-delivery-queue in chunks of exactly up to 500
      for (const [key, groupSubs] of groupedData.entries()) {
        const [locale] = key.split('_');
        
        // Match content language
        const content = campaign.contents.find(c => c.locale === locale) || campaign.contents[0]; 
        
        // Chunk into 500s
        for (let i = 0; i < groupSubs.length; i += 500) {
          const chunk = groupSubs.slice(i, i + 500);
          
          await this.deliveryQueue.add('deliver-multicast', {
            campaignId: campaign.id,
            pwaAppId,
            subscriptions: chunk.map(c => ({
              endpoint: c.endpoint,
              keys: { p256dh: c.p256dh, auth: c.authKey },
            })),
            userIds: chunk.map(c => c.id),
            dailyFrequencyLimit: campaign.dailyFrequencyLimit ?? undefined,
            content: {
              title: content?.title ?? '',
              body: content?.body ?? '',
              deeplink: content?.deeplink ?? undefined,
            }
          });
        }
      }

      cursor = subscribers[subscribers.length - 1].id;
      
      // Update checkpoint securely
      await this.prisma.pushCampaign.update({
        where: { id: campaign.id },
        data: { lastCursorId: cursor },
      });
    }

    this.logger.log(`Finished resolver for campaign ${campaignId}`);
  }
}
