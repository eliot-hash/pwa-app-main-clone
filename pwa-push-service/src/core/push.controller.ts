import { Controller } from '@nestjs/common';
import { GrpcMethod } from '@nestjs/microservices';
import { PushService } from './push.service';
import {
  GetPushConfigDto,
  RegisterSubscriberDto,
  TrackPushEventDto,
  RunCampaignDispatchDto,
  TestBroadcastDto,
} from '../../../pwa-shared/src';

@Controller()
export class PushController {
  constructor(private readonly pushService: PushService) {}

  @GrpcMethod('PushService', 'GetPushConfig')
  async getPushConfig(data: GetPushConfigDto) {
    return this.pushService.getPushConfig(data.pwaAppId);
  }

  @GrpcMethod('PushService', 'RegisterSubscriber')
  async registerSubscriber(data: RegisterSubscriberDto) {
    return this.pushService.registerSubscriber(data);
  }

  @GrpcMethod('PushService', 'TrackPushEvent')
  async trackPushEvent(data: TrackPushEventDto) {
    return this.pushService.trackPushEvent(data);
  }

  @GrpcMethod('PushService', 'RunCampaignDispatch')
  async runCampaignDispatch(data: RunCampaignDispatchDto) {
    return this.pushService.runCampaignDispatch(data);
  }

  @GrpcMethod('PushService', 'TestBroadcast')
  async testBroadcast(data: TestBroadcastDto) {
    return this.pushService.testBroadcast(data);
  }
}
