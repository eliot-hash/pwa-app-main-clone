import { Controller } from "@nestjs/common";
import { GrpcMethod } from "@nestjs/microservices";
import { PushService } from "./push.service";
import {
  GetPushConfigDto,
  RegisterSubscriberDto,
  TrackPushEventDto,
  UpdateSubscriberStateDto,
  TestBroadcastDto,
  CreateScenarioSetDto,
  UpsertScenarioDto,
  Audit,
  SerializedScope,
} from "../../../pwa-shared/src";

@Controller()
export class PushGrpcController {
  constructor(private readonly pushService: PushService) {}

  @GrpcMethod("PushService", "GetPushConfig")
  getPushConfig(data: GetPushConfigDto) {
    return this.pushService.getPushConfig(data.pwaAppId);
  }

  @GrpcMethod("PushService", "RegisterSubscriber")
  registerSubscriber(data: RegisterSubscriberDto & { pwaAppId: string }) {
    const { pwaAppId, ...dto } = data;
    return this.pushService.registerSubscriber(pwaAppId, dto);
  }

  @GrpcMethod("PushService", "UpdateSubscriberState")
  updateSubscriberState(data: UpdateSubscriberStateDto) {
    return this.pushService.updateSubscriberState(data);
  }

  @GrpcMethod("PushService", "UpdateSubscriberLocale")
  updateSubscriberLocale(data: { endpoint: string; lang: string }) {
    return this.pushService.updateSubscriberLocale(data.endpoint, data.lang);
  }

  @GrpcMethod("PushService", "TrackPushEvent")
  trackPushEvent(data: TrackPushEventDto) {
    return this.pushService.trackPushEvent(data);
  }

  @GrpcMethod("PushService", "TestBroadcast")
  testBroadcast(data: TestBroadcastDto & { pwaAppId: string }) {
    const { pwaAppId, ...dto } = data;
    return this.pushService.testBroadcast(pwaAppId, dto);
  }

  @GrpcMethod("PushService", "GetScenarios")
  async getScenarios(data: { scope?: SerializedScope }) {
    const items = await this.pushService.getScenarios(data?.scope);
    return { items };
  }

  @GrpcMethod("PushService", "GetScenarioStats")
  async getScenarioStats(data: { scope?: SerializedScope }) {
    const items = await this.pushService.getScenarioStats(data?.scope);
    return { items };
  }

  @GrpcMethod("PushService", "GetScenario")
  getScenario(data: { id: string; scope?: SerializedScope }) {
    return this.pushService.getScenario(data.id, data.scope);
  }

  @GrpcMethod("PushService", "CreateScenario")
  @Audit({ action: "push-scenario.create", entityType: "PushScenario" })
  createScenario(
    data: CreateScenarioSetDto & {
      userId: string;
      orgId?: string;
      teamId?: string;
    },
  ) {
    const { userId, orgId, teamId, ...dto } = data;
    return this.pushService.createScenario(
      dto,
      userId,
      orgId || null,
      teamId || null,
    );
  }

  @GrpcMethod("PushService", "UpsertScenario")
  @Audit({
    action: "push-scenario.upsert",
    entityType: "PushScenario",
    entityIdFrom: "arg",
  })
  upsertScenario(
    data: UpsertScenarioDto & {
      id: string;
      userId: string;
      scope?: SerializedScope;
    },
  ) {
    const { id, userId, scope, ...dto } = data;
    return this.pushService.upsertScenario(id, dto, userId, scope);
  }

  @GrpcMethod("PushService", "DeleteScenario")
  @Audit({
    action: "push-scenario.delete",
    entityType: "PushScenario",
    entityIdFrom: "arg",
  })
  deleteScenario(data: { id: string; scope?: SerializedScope }) {
    return this.pushService.deleteScenario(data.id, data.scope);
  }
}
