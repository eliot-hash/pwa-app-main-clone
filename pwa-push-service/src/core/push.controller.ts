import { Controller } from '@nestjs/common';
import { GrpcMethod } from '@nestjs/microservices';
import { PushService } from './push.service';

@Controller()
export class PushController {
  constructor(private readonly pushService: PushService) {}

  @GrpcMethod('PushService', 'GetPushConfig')
  async getPushConfig(data: { pwaAppId: string }) {
    return this.pushService.getPushConfig(data.pwaAppId);
  }

  @GrpcMethod('PushService', 'RegisterSubscriber')
  async registerSubscriber(data: any) {
    return this.pushService.registerSubscriber(data);
  }

  @GrpcMethod('PushService', 'TrackPushEvent')
  async trackPushEvent(data: any) {
    return this.pushService.trackPushEvent(data);
  }

  @GrpcMethod('PushService', 'RunCampaignDispatch')
  async runCampaignDispatch(data: any) {
    return this.pushService.runCampaignDispatch(data);
  }

  @GrpcMethod('PushService', 'TestBroadcast')
  async testBroadcast(data: { pwaAppId: string; title: string; body: string; deeplink?: string }) {
    return this.pushService.testBroadcast(data);
  }
}
