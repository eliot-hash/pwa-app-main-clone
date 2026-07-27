import { Module } from '@nestjs/common';
import { ScheduleModule } from '@nestjs/schedule';
import { BullModule } from '@nestjs/bullmq';
import { ClientsModule, Transport } from '@nestjs/microservices';
import { join } from 'path';
import { GrpcAuthModule } from '../../../pwa-shared/src/modules/auth/grpc-auth.module';
import { PushGrpcController } from './push.grpc.controller';
import { PushSplitController } from './push-split.controller';
import { PushService } from './push.service';
import { PushSplitService } from './push-split.service';
import { PushSplitRepository } from './push-split.repository';
import { WebPushService } from './web-push.service';
import { ScenarioRepository } from './scenario.repository';
import { SchedulerService } from './workers/scheduler.service';
import { DispatchWorker } from './workers/dispatch.worker';
import { DeliveryWorker } from './workers/delivery.worker';
import { EventWorker } from './workers/event.worker';
import {
  QUEUE_SCENARIO_DISPATCH,
  QUEUE_PUSH_DELIVERY,
  QUEUE_PUSH_EVENT,
} from './constants';

const PROTO_DIR = join(process.env.PROTO_DIR || process.cwd(), 'protos');

@Module({
  imports: [
    ScheduleModule.forRoot(),
    GrpcAuthModule,
    ClientsModule.register([
      {
        name: 'AUTH_PACKAGE',
        transport: Transport.GRPC,
        options: {
          package: 'auth.v1',
          protoPath: join(PROTO_DIR, 'auth.proto'),
          url: process.env.AUTH_SERVICE_GRPC_URL || 'localhost:50051',
          loader: {
            includeDirs: [PROTO_DIR],
            keepCase: false,
            longs: String,
            enums: String,
            defaults: true,
            oneofs: true,
          },
        },
      },
    ]),
    BullModule.registerQueue(
      { name: QUEUE_SCENARIO_DISPATCH },
      { name: QUEUE_PUSH_DELIVERY },
      { name: QUEUE_PUSH_EVENT },
    ),
  ],
  controllers: [PushGrpcController, PushSplitController],
  providers: [
    PushService,
    PushSplitService,
    PushSplitRepository,
    WebPushService,
    ScenarioRepository,
    SchedulerService,
    DispatchWorker,
    DeliveryWorker,
    EventWorker,
  ],
})
export class PushModule {}
