import { Processor, WorkerHost } from '@nestjs/bullmq';
import { Job } from 'bullmq';
import { Injectable, Logger } from '@nestjs/common';
import { PushService } from '../push.service';
import { QUEUE_ANALYTICS_EVENTS } from '../constants';

@Processor(QUEUE_ANALYTICS_EVENTS)
@Injectable()
export class AnalyticsWorker extends WorkerHost {
  private readonly logger = new Logger(AnalyticsWorker.name);

  constructor(private pushService: PushService) {
    super();
  }

  async process(job: Job<any>) {
    const { campaignId, eventType } = job.data;
    this.logger.debug(`Processing analytics event: ${eventType} for campaign ${campaignId}`);

    await this.pushService.trackPushEvent({
      campaignId,
      eventType
    });
  }
}
