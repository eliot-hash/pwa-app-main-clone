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
    const utcH = now.getUTCHours();
    const utcM = now.getUTCMinutes();
    const utcDow = now.getUTCDay(); // 0=Sun

    // Load all active subscribers with timezone
    const subscribers = await this.prisma.pushSubscriber.findMany({
      where: { isActive: true, isPushEnabled: true },
      select: {
        id: true,
        sessionId: true,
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
      },
    });

    if (!subscribers.length) return;

    for (const sub of subscribers) {
      const tz = sub.timezone || 'UTC';
      let localH: number;
      let localM: number;
      let localDow: number;

      try {
        const localDate = new Date(now.toLocaleString('en-US', { timeZone: tz }));
        localH = localDate.getHours();
        localM = localDate.getMinutes();
        localDow = localDate.getDay();
      } catch {
        // fall back to UTC if tz is invalid
        localH = utcH;
        localM = utcM;
        localDow = utcDow;
      }

      const timeLocal = `${String(localH).padStart(2, '0')}:${String(localM).padStart(2, '0')}`;

      const payload: DispatchJobPayload = {
        subscriber: {
          subscriberId: sub.id,
          sessionId: sub.sessionId,
          pwaAppId: sub.pwaAppId,
          endpoint: sub.endpoint,
          p256dh: sub.p256dh,
          authKey: sub.authKey,
          lang: sub.lang ?? undefined,
          geo: sub.geo ?? undefined,
          hasInstall: sub.hasInstall,
          hasRegistration: sub.hasRegistration,
          hasDeposit: sub.hasDeposit,
        },
        scheduledForUtc: now.toISOString(),
        dayOfWeek: localDow,
        timeLocal,
      };

      await this.dispatchQueue.add('dispatch', payload, {
        removeOnComplete: 100,
        removeOnFail: 50,
      });
    }

    this.logger.debug(`Scheduler tick: queued ${subscribers.length} dispatch jobs for ${timeLocal ?? 'UTC'}`);
  }
}
