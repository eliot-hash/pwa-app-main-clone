import { Module } from '@nestjs/common';
import { ScheduleModule } from '@nestjs/schedule';
import { BullModule } from '@nestjs/bullmq';
import { PushController } from './push.controller';
import { PushService } from './push.service';
import { WebPushService } from './web-push.service';
import { PushValidatorService } from './validator.service';
import { SegmentFilteringEngine } from './segment-engine.service';
import { SchedulerService } from './workers/scheduler.service';
import { ResolverWorker } from './workers/resolver.worker';
import { DeliveryWorker } from './workers/delivery.worker';
import { TriggerWorker } from './workers/trigger.worker';
import { AnalyticsWorker } from './workers/analytics.worker';

import { 
  QUEUE_CAMPAIGN_SCHEDULER,
  QUEUE_CAMPAIGN_RESOLVER,
  QUEUE_PUSH_DELIVERY,
  QUEUE_TRIGGER_EVENTS,
  QUEUE_ANALYTICS_EVENTS
} from './constants';

@Module({
  imports: [
    ScheduleModule.forRoot(),
    BullModule.registerQueue(
      { name: QUEUE_CAMPAIGN_SCHEDULER },
      { name: QUEUE_CAMPAIGN_RESOLVER },
      { name: QUEUE_PUSH_DELIVERY },
      { name: QUEUE_TRIGGER_EVENTS },
      { name: QUEUE_ANALYTICS_EVENTS },
    ),
  ],
  controllers: [PushController],
  providers: [
    PushService,
    WebPushService,
    PushValidatorService,
    SegmentFilteringEngine,
    SchedulerService,
    ResolverWorker,
    DeliveryWorker,
    TriggerWorker,
    AnalyticsWorker
  ],
})
export class PushModule {}
