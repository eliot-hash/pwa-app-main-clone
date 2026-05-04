import { Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { PrismaClient } from '@prisma/client';
import { InjectQueue } from '@nestjs/bullmq';
import { Queue } from 'bullmq';
import { QUEUE_CAMPAIGN_RESOLVER } from '../constants';

@Injectable()
export class SchedulerService {
  private readonly logger = new Logger(SchedulerService.name);
  private prisma = new PrismaClient();

  constructor(
    @InjectQueue(QUEUE_CAMPAIGN_RESOLVER) private resolverQueue: Queue,
  ) {}

  @Cron(CronExpression.EVERY_MINUTE)
  async dispatchScheduledCampaigns() {
    this.logger.debug('Checking for scheduled push campaigns...');
  
    const campaigns = await this.prisma.pushCampaign.findMany({
      where: {
        status: 'draft',
        scheduleTime: {
          lte: new Date(),
        },
      },
      include: {
        segments: true,
      }
    });

    for (const campaign of campaigns) {
      if (campaign.scheduleTime) {
        this.logger.log(`Dispatching scheduled campaign ${campaign.id} to resolver...`);
        
        await this.resolverQueue.add('resolve-audience', {
          campaignId: campaign.id,
          pwaAppId: campaign.pwaAppId,
          dailyFrequencyLimit: campaign.dailyFrequencyLimit,
        });

        // Mark it as processing so it doesn't get picked up again
        await this.prisma.pushCampaign.update({
          where: { id: campaign.id },
          data: { status: 'active' } // 'active' or equivalent processing status
        });
      }
    }
  }
}
