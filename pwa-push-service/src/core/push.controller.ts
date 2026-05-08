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
  UpdateScenarioSetDto,
  CreateScenarioSlotDto,
  UpdateScenarioSlotDto,
  CreateScenarioRuleDto,
  UpdateScenarioRuleDto,
} from '../../../pwa-shared/src';

@Controller()
export class PushController {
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

  @GrpcMethod('PushService', 'GetScenarios')
  getScenarios(_: any) {
    return this.pushService.getScenarios();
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

  @GrpcMethod('PushService', 'UpdateScenario')
  updateScenario(data: UpdateScenarioSetDto & { id: string; userId: string }) {
    const { id, userId, ...dto } = data;
    return this.pushService.updateScenario(id, dto, userId);
  }

  @GrpcMethod('PushService', 'DeleteScenario')
  deleteScenario(data: { id: string }) {
    return this.pushService.deleteScenario(data.id);
  }

  @GrpcMethod('PushService', 'CreateSlot')
  createSlot(data: CreateScenarioSlotDto & { setId: string }) {
    const { setId, ...dto } = data;
    return this.pushService.createSlot(setId, dto);
  }

  @GrpcMethod('PushService', 'UpdateSlot')
  updateSlot(data: UpdateScenarioSlotDto & { slotId: string }) {
    const { slotId, ...dto } = data;
    return this.pushService.updateSlot(slotId, dto);
  }

  @GrpcMethod('PushService', 'DeleteSlot')
  deleteSlot(data: { slotId: string }) {
    return this.pushService.deleteSlot(data.slotId);
  }

  @GrpcMethod('PushService', 'UpsertRule')
  upsertRule(data: CreateScenarioRuleDto & { slotId: string }) {
    const { slotId, ...dto } = data;
    return this.pushService.upsertRule(slotId, dto);
  }

  @GrpcMethod('PushService', 'UpdateRule')
  updateRule(data: UpdateScenarioRuleDto & { ruleId: string }) {
    const { ruleId, ...dto } = data;
    return this.pushService.updateRule(ruleId, dto);
  }

  @GrpcMethod('PushService', 'DeleteRule')
  deleteRule(data: { ruleId: string }) {
    return this.pushService.deleteRule(data.ruleId);
  }
}
