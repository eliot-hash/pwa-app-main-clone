import { Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { PrismaClient } from '@prisma/client';
import { InjectQueue } from '@nestjs/bullmq';
import { Queue } from 'bullmq';
import { QUEUE_SCENARIO_DISPATCH } from '../constants';
import { DispatchJobPayload } from '../../../../pwa-shared/src';

@Injectable()
export class SchedulerService {
  private readonly logger = new Logger(SchedulerService.name);
  private prisma = new PrismaClient();

  constructor(
    @InjectQueue(QUEUE_SCENARIO_DISPATCH) private dispatchQueue: Queue,
  ) {}

  @Cron(CronExpression.EVERY_MINUTE)
  async tick() {
    const now = new Date();

    const subscribers = await this.prisma.pushSubscriber.findMany({
      where: { isActive: true, isPushEnabled: true },
      select: {
        id: true,
        pwaAppId: true,
        endpoint: true,
        p256dh: true,
        authKey: true,
        geo: true,
        lang: true,
        timezone: true,
        hasInstall: true,
        hasRegistration: true,
        hasDeposit: true,
        assignedScenarioSetId: true,
      },
    });

    if (!subscribers.length) return;

    for (const sub of subscribers) {
      const { timeLocal, dayOfWeek } = this.toLocalTime(now, sub.timezone);

      const payload: DispatchJobPayload = {
        subscriber: {
          subscriberId: sub.id,
          pwaAppId: sub.pwaAppId,
          endpoint: sub.endpoint,
          p256dh: sub.p256dh,
          authKey: sub.authKey,
          lang: sub.lang ?? undefined,
          geo: sub.geo ?? undefined,
          hasInstall: sub.hasInstall,
          hasRegistration: sub.hasRegistration,
          hasDeposit: sub.hasDeposit,
          assignedScenarioSetId: sub.assignedScenarioSetId,
        },
        scheduledForUtc: now.toISOString(),
        dayOfWeek,
        timeLocal,
      };

      await this.dispatchQueue.add('dispatch', payload, {
        removeOnComplete: 100,
        removeOnFail: 50,
      });
    }

    this.logger.debug(`Scheduler tick: queued ${subscribers.length} dispatch jobs at ${now.toISOString()}`);
  }

  private toLocalTime(now: Date, tz: string | null): { timeLocal: string; dayOfWeek: number } {
    const zone = tz || 'UTC';
    try {
      const parts = new Intl.DateTimeFormat('en-US', {
        timeZone: zone,
        hour: '2-digit',
        minute: '2-digit',
        weekday: 'short',
        hour12: false,
      }).formatToParts(now);

      const h = parts.find(p => p.type === 'hour')!.value;
      const m = parts.find(p => p.type === 'minute')!.value;
      const wd = parts.find(p => p.type === 'weekday')!.value;

      const DOW = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
      return {
        timeLocal: `${h.padStart(2, '0')}:${m.padStart(2, '0')}`,
        dayOfWeek: DOW.indexOf(wd),
      };
    } catch {
      return {
        timeLocal: `${String(now.getUTCHours()).padStart(2, '0')}:${String(now.getUTCMinutes()).padStart(2, '0')}`,
        dayOfWeek: now.getUTCDay(),
      };
    }
  }
}
