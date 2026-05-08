import { Processor, WorkerHost } from '@nestjs/bullmq';
import { Job } from 'bullmq';
import { Injectable, Logger } from '@nestjs/common';
import { WebPushService } from '../web-push.service';
import { QUEUE_PUSH_DELIVERY } from '../constants';
import Redis from 'ioredis';
import { ConfigService } from '@nestjs/config';
import { DeliveryJobPayload } from '../../../../pwa-shared/src';

@Processor(QUEUE_PUSH_DELIVERY)
@Injectable()
export class DeliveryWorker extends WorkerHost {
  private readonly logger = new Logger(DeliveryWorker.name);
  private redis: Redis;

  constructor(
    private readonly webPushService: WebPushService,
    private config: ConfigService,
  ) {
    super();
    this.redis = new Redis({
      host: this.config.get('REDIS_HOST', 'localhost'),
      port: this.config.get<number>('REDIS_PORT', 6379),
      password: this.config.get('REDIS_PASSWORD'),
    });
  }

  async process(job: Job<DeliveryJobPayload>) {
    const { campaignId, pwaAppId, subscriptions, userIds, dailyFrequencyLimit, content } = job.data;
    this.logger.log(`Delivery Worker: processing batch of ${subscriptions.length} for campaign ${campaignId}`);

    let finalSubscriptions = subscriptions;

    if (dailyFrequencyLimit && userIds?.length > 0) {
      finalSubscriptions = await this.applyRateLimits(userIds, subscriptions, dailyFrequencyLimit);

      if (finalSubscriptions.length === 0) {
        this.logger.log(`All subscriptions skipped due to frequency capping.`);
        return;
      }
    }

    try {
      const result = await this.webPushService.sendNotifications(pwaAppId, finalSubscriptions, {
        title: content.title,
        body: content.body,
        deeplink: content.deeplink,
        campaignId,
      });

      this.logger.log(`Web Push delivery: success=${result.successCount}, failures=${result.failureCount}`);
    } catch (e) {
      this.logger.error('Web Push batch delivery failed', e);
      throw e;
    }
  }

  private async applyRateLimits(
    userIds: string[],
    subscriptions: any[],
    limit: number,
  ): Promise<any[]> {
    const today = new Date().toISOString().split('T')[0];
    const pipeline = this.redis.pipeline();

    userIds.forEach((id) => pipeline.get(`push_limit:${id}:${today}`));

    const results = await pipeline.exec();
    if (!results) return subscriptions;

    const allowed: any[] = [];
    const incrPipeline = this.redis.pipeline();

    results.forEach((res, index) => {
      const [, val] = res;
      const currentCount = parseInt((val as string) || '0', 10);

      if (currentCount < limit) {
        allowed.push(subscriptions[index]);
        incrPipeline.incr(`push_limit:${userIds[index]}:${today}`);
        incrPipeline.expire(`push_limit:${userIds[index]}:${today}`, 86400);
      }
    });

    if (allowed.length > 0) {
      await incrPipeline.exec();
    }

    return allowed;
  }
}
