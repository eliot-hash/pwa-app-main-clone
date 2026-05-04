import { Controller } from '@nestjs/common';
import { GrpcMethod } from '@nestjs/microservices';
import { PushService } from './push.service';

@Controller()
export class PushController {
  constructor(private readonly pushService: PushService) {}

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
}
