import { Controller } from '@nestjs/common';
import { GrpcMethod } from '@nestjs/microservices';
import { PushService } from './push.service';
import {
  GetPushConfigDto,
  RegisterSubscriberDto,
  TrackPushEventDto,
  UpdateSubscriberStateDto,
  TestBroadcastDto,
  CreateScenarioSetDto,
  UpsertScenarioDto,
  GetPushAnalyticsDto,
} from '../../../pwa-shared/src';

@Controller()
export class PushGrpcController {
  constructor(private readonly pushService: PushService) {}

  @GrpcMethod('PushService', 'GetPushConfig')
  getPushConfig(data: GetPushConfigDto) {
    return this.pushService.getPushConfig(data.pwaAppId);
  }

  @GrpcMethod('PushService', 'RegisterSubscriber')
  registerSubscriber(data: RegisterSubscriberDto) {
    return this.pushService.registerSubscriber(data);
  }

  @GrpcMethod('PushService', 'UpdateSubscriberState')
  updateSubscriberState(data: UpdateSubscriberStateDto) {
    return this.pushService.updateSubscriberState(data);
  }

  @GrpcMethod('PushService', 'TrackPushEvent')
  trackPushEvent(data: TrackPushEventDto) {
    return this.pushService.trackPushEvent(data);
  }

  @GrpcMethod('PushService', 'TestBroadcast')
  testBroadcast(data: TestBroadcastDto) {
    return this.pushService.testBroadcast(data);
  }

  // ─── Scenario CRUD ─────────────────────────────────────────────────────

  @GrpcMethod('PushService', 'GetScenarios')
  async getScenarios(_: any) {
    const items = await this.pushService.getScenarios();
    return { items };
  }

  @GrpcMethod('PushService', 'GetScenario')
  getScenario(data: { id: string }) {
    return this.pushService.getScenario(data.id);
  }

  @GrpcMethod('PushService', 'CreateScenario')
  createScenario(data: CreateScenarioSetDto & { userId: string }) {
    const { userId, ...dto } = data;
    return this.pushService.createScenario(dto, userId);
  }

  /** Replaces full scenario config in one call */
  @GrpcMethod('PushService', 'UpsertScenario')
  upsertScenario(data: UpsertScenarioDto & { id: string; userId: string }) {
    const { id, userId, ...dto } = data;
    return this.pushService.upsertScenario(id, dto, userId);
  }

  @GrpcMethod('PushService', 'DeleteScenario')
  deleteScenario(data: { id: string }) {
    return this.pushService.deleteScenario(data.id);
  }

  @GrpcMethod('PushService', 'GetAnalytics')
  getAnalytics(data: GetPushAnalyticsDto) {
    return this.pushService.getAnalytics(data);
  }
}
