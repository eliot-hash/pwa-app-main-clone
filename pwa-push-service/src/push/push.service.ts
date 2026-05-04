import { Injectable, Logger } from '@nestjs/common';
import { FcmService } from './fcm.service';
import { PushValidatorService } from './validator.service';
import { PrismaClient } from '@prisma/client';

@Injectable()
export class PushService {
  private prisma: PrismaClient;
  private logger = new Logger(PushService.name);

  constructor(
    private readonly fcmService: FcmService,
    private readonly validator: PushValidatorService,
  ) {
    this.prisma = new PrismaClient();
  }

  async registerSubscriber(data: { deviceId: string; pwaAppId: string; fcmToken: string; locale?: string; deviceOs?: any }) {
    this.logger.log(`Registering subscriber ${data.deviceId} for app ${data.pwaAppId}`);
    try {
      await this.prisma.pushSubscriber.upsert({
        where: {
          deviceId_pwaAppId: {
            deviceId: data.deviceId,
            pwaAppId: data.pwaAppId,
          }
        },
        update: {
          fcmToken: data.fcmToken,
          locale: data.locale,
          lastSeenAt: new Date(),
        },
        create: {
          deviceId: data.deviceId,
          pwaAppId: data.pwaAppId,
          fcmToken: data.fcmToken,
          locale: data.locale,
          lastSeenAt: new Date(),
        }
      });
      return { success: true };
    } catch (e) {
      this.logger.error("Failed to register subscriber:", e);
      return { success: false };
    }
  }

  async trackPushEvent(data: { campaignId: string; eventType: string }) {
    const today = new Date();
    today.setUTCHours(0,0,0,0);
    
    // Safe typing since we updated Prisma
    const updateQuery: any = {};
    if (data.eventType === 'delivered') updateQuery['delivered'] = { increment: 1 };
    if (data.eventType === 'opened') updateQuery['opened'] = { increment: 1 };
    if (data.eventType === 'converted') updateQuery['conversions'] = { increment: 1 };

    await this.prisma.pushAnalytics.upsert({
      where: {
        campaignId_date: {
          campaignId: data.campaignId,
          date: today,
        }
      },
      update: updateQuery,
      create: {
        campaignId: data.campaignId,
        date: today,
        sent: data.eventType === 'sent' ? 1 : 0,
        delivered: data.eventType === 'delivered' ? 1 : 0,
        opened: data.eventType === 'opened' ? 1 : 0,
        conversions: data.eventType === 'converted' ? 1 : 0,
      }
    });
    return { success: true };
  }

  async runCampaignDispatch(data: { campaignId: string }) {
    this.logger.log(`Running campaign dispatch: ${data.campaignId}`);
    this.validator.validateCampaign(data);
    return { success: true };
  }
}
