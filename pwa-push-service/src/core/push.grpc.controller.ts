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
  AssignPushConfigDto,
  Audit,
} from '../../../pwa-shared/src';

@Controller()
export class PushGrpcController {
  constructor(private readonly pushService: PushService) {}

  @GrpcMethod('PushService', 'GetPushConfig')
  getPushConfig(data: GetPushConfigDto) {
    return this.pushService.getPushConfig(data.pwaAppId);
  }

  @GrpcMethod('PushService', 'RegisterSubscriber')
  registerSubscriber(data: RegisterSubscriberDto & { pwaAppId: string }) {
    const { pwaAppId, ...dto } = data;
    return this.pushService.registerSubscriber(pwaAppId, dto);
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
  testBroadcast(data: TestBroadcastDto & { pwaAppId: string }) {
    const { pwaAppId, ...dto } = data;
    return this.pushService.testBroadcast(pwaAppId, dto);
  }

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
  @Audit({ action: 'push-scenario.create', entityType: 'PushScenario' })
  createScenario(data: CreateScenarioSetDto & { userId: string }) {
    const { userId, ...dto } = data;
    return this.pushService.createScenario(dto, userId);
  }

  @GrpcMethod('PushService', 'UpsertScenario')
  @Audit({ action: 'push-scenario.upsert', entityType: 'PushScenario', entityIdFrom: 'arg' })
  upsertScenario(data: UpsertScenarioDto & { id: string; userId: string }) {
    const { id, userId, ...dto } = data;
    return this.pushService.upsertScenario(id, dto, userId);
  }

  @GrpcMethod('PushService', 'DeleteScenario')
  @Audit({ action: 'push-scenario.delete', entityType: 'PushScenario', entityIdFrom: 'arg' })
  deleteScenario(data: { id: string }) {
    return this.pushService.deleteScenario(data.id);
  }

  @GrpcMethod('PushService', 'AssignPushConfig')
  @Audit({ action: 'push-scenario.assign', entityType: 'PwaApp', entityIdFrom: 'arg' })
  assignPushConfig(data: AssignPushConfigDto) {
    // Over gRPC an unset pushConfigId arrives as '' — treat that as "clear".
    return this.pushService.assignPushConfig({
      pwaAppId: data.pwaAppId,
      pushConfigId: data.pushConfigId || null,
    });
  }
}
