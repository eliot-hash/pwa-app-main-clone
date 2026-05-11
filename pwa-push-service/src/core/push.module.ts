import { Module } from '@nestjs/common';
import { ScheduleModule } from '@nestjs/schedule';
import { BullModule } from '@nestjs/bullmq';
import { PushGrpcController } from './push.grpc.controller';
import { PushService } from './push.service';
import { WebPushService } from './web-push.service';
import { ScenarioRepository } from './scenario.repository';
import { SchedulerService } from './workers/scheduler.service';
import { DispatchWorker } from './workers/dispatch.worker';
import { DeliveryWorker } from './workers/delivery.worker';
import { TranslationWorker } from './workers/translation.worker';
import {
  QUEUE_SCENARIO_DISPATCH,
  QUEUE_PUSH_DELIVERY,
  QUEUE_PUSH_TRANSLATION,
} from './constants';

@Module({
  imports: [
    ScheduleModule.forRoot(),
    BullModule.registerQueue(
      { name: QUEUE_SCENARIO_DISPATCH },
      { name: QUEUE_PUSH_DELIVERY },
      { name: QUEUE_PUSH_TRANSLATION },
    ),
  ],
  controllers: [PushGrpcController],
  providers: [
    PushService,
    WebPushService,
    ScenarioRepository,
    SchedulerService,
    DispatchWorker,
    DeliveryWorker,
    TranslationWorker,
  ],
})
export class PushModule {}
