import { Injectable, Logger } from "@nestjs/common";
import { RpcException } from "@nestjs/microservices";
import { status as grpcStatus } from "@grpc/grpc-js";
import { InjectQueue } from "@nestjs/bullmq";
import { Queue } from "bullmq";
import { PrismaClient, Prisma } from "@prisma/client";
import * as geoip from "geoip-country";
import { WebPushService } from "./web-push.service";
import { ScenarioRepository } from "./scenario.repository";
import { QUEUE_PUSH_EVENT } from "./constants";
import {
  RegisterSubscriberDto,
  TestBroadcastDto,
  TrackPushEventDto,
  UpdateSubscriberStateDto,
  CreateScenarioSetDto,
  UpsertScenarioDto,
  PushEventJobPayload,
  SerializedScope,
  pickWeighted,
} from "../../../pwa-shared/src";

@Injectable()
export class PushService {
  private prisma = new PrismaClient();
  private logger = new Logger(PushService.name);

  constructor(
    private readonly webPushService: WebPushService,
    private readonly repo: ScenarioRepository,
    @InjectQueue(QUEUE_PUSH_EVENT) private readonly eventQueue: Queue,
  ) {}

  async getPushConfig(pwaAppId: string) {
    const app = await this.prisma.pwaApp.findUnique({
      where: { id: pwaAppId },
      select: { vapidPublicKey: true },
    });
    if (!app?.vapidPublicKey)
      throw new Error("VAPID not configured for this PWA");
    return { vapidPublicKey: app.vapidPublicKey };
  }

  async registerSubscriber(pwaAppId: string, data: RegisterSubscriberDto) {
    try {
      const geo =
        data.geo ||
        (data.clientIp ? (geoip.lookup(data.clientIp)?.country ?? null) : null);

      const subscriber = await this.prisma.pushSubscriber.upsert({
        where: { endpoint: data.endpoint },
        update: {
          pwaAppId,
          p256dh: data.p256dh,
          authKey: data.authKey,
          geo,
          lang: data.lang,
          timezone: data.timezone,
          lastSeenAt: new Date(),
          isActive: true,
          isPushEnabled: true,
          hasInstall: true,
        },
        create: {
          pwaAppId,
          sessionId: data.sessionId ?? null,
          endpoint: data.endpoint,
          p256dh: data.p256dh,
          authKey: data.authKey,
          geo,
          lang: data.lang,
          timezone: data.timezone,
          hasInstall: true,
        },
        select: { id: true, assignedScenarioSetId: true },
      });

      // Split Pushes: if the PWA has a push split, assign this subscriber ONE
      // scenario set deterministically by weight (same math as the router's PWA
      // split). Assigned once and kept sticky across re-subscribes.
      if (!subscriber.assignedScenarioSetId) {
        await this.assignSplitScenario(
          subscriber.id,
          pwaAppId,
          data.sessionId ?? data.endpoint,
        );
      }
      return { success: true };
    } catch (e) {
      this.logger.error("Failed to register subscriber:", e);
      return { success: false };
    }
  }

  // Picks one scenario set from the PWA's push split by weighted deterministic
  // math (mirrors the router) and binds it to the subscriber. No-op when the
  // PWA has no split. Stable order (ORDER BY id) matches the router.
  private async assignSplitScenario(
    subscriberId: string,
    pwaAppId: string,
    identifier: string,
  ) {
    try {
      const split = await this.prisma.pushSplit.findFirst({
        where: { pwaAppId, isDeleted: false },
        include: { items: { orderBy: { id: "asc" } } },
      });
      if (!split || !split.items.length) return;

      const picked = pickWeighted(
        identifier,
        split.items.map((i) => ({
          scenarioSetId: i.scenarioSetId,
          weight: i.weight,
        })),
      );
      if (!picked) return;

      await this.prisma.pushSubscriber.update({
        where: { id: subscriberId },
        data: { assignedScenarioSetId: picked.scenarioSetId },
      });
    } catch (e) {
      // Assignment must never break subscription.
      this.logger.error("Failed to assign split-push scenario", e);
    }
  }

  async updateSubscriberState(data: UpdateSubscriberStateDto) {
    const update: any = { lastEventAt: new Date() };
    if (data.hasInstall !== undefined) update.hasInstall = data.hasInstall;
    if (data.hasRegistration !== undefined)
      update.hasRegistration = data.hasRegistration;
    if (data.hasDeposit !== undefined) update.hasDeposit = data.hasDeposit;
    await this.prisma.pushSubscriber.updateMany({
      where: { pwaAppId: data.pwaAppId },
      data: update,
    });

    await this.scheduleEventTriggers(data.pwaAppId);
    return { success: true };
  }

  // Auto-detect locale change: the active-session subscriber calls this when the
  // device language changed, so its future pushes switch localization. Keyed by
  // the (unique) subscription endpoint.
  async updateSubscriberLocale(endpoint: string, lang: string) {
    if (!endpoint || !lang) return { success: false };
    const res = await this.prisma.pushSubscriber.updateMany({
      where: { endpoint },
      data: { lang, lastSeenAt: new Date() },
    });
    return { success: res.count > 0 };
  }

  /**
   * For an event-scheduled PWA, enqueue each active trigger as a delayed job.
   * The event worker re-evaluates each subscriber's condition at fire time, so
   * only genuinely-matching subscribers get delivered. A stable jobId collapses
   * repeated state updates into a single pending fire per (pwa, trigger).
   */
  private async scheduleEventTriggers(pwaAppId: string) {
    const set = await this.repo.getPwaScenarioSet(pwaAppId, "event");
    if (!set) return;

    for (const trigger of set.triggers) {
      const payload: PushEventJobPayload = {
        pwaAppId,
        triggerId: trigger.id,
        conditionType: trigger.conditionType,
      };
      await this.eventQueue.add("event-trigger", payload, {
        delay: trigger.delayMinutes * 60_000,
        jobId: `${pwaAppId}:${trigger.id}`,
        removeOnComplete: 200,
        removeOnFail: 100,
      });
    }
  }

  async trackPushEvent(data: TrackPushEventDto) {
    const update: any = {};
    if (data.eventType === "delivered") update.deliveredAt = new Date();
    if (data.eventType === "opened") update.openAt = new Date();
    if (data.eventType === "clicked") update.clickAt = new Date();
    if (data.eventType === "converted") {
      update.conversionAt = new Date();
      update.conversionType = "conversion";
    }
    await this.repo.updateSendLog(data.sendLogId, update);
    return { success: true };
  }

  async testBroadcast(pwaAppId: string, data: TestBroadcastDto) {
    const subs = await this.prisma.pushSubscriber.findMany({
      where: { pwaAppId, isActive: true, isPushEnabled: true },
      take: 100,
    });
    if (!subs.length) return { successCount: 0, failureCount: 0 };

    const now = new Date();
    let successCount = 0;
    let failureCount = 0;

    await Promise.all(
      subs.map(async (s) => {
        const log = await this.repo.createSendLog({
          subscriberId: s.id,
          pwaAppId,
          scheduledForUtc: now,
        });

        const result = await this.webPushService.sendNotifications(
          pwaAppId,
          [
            {
              endpoint: s.endpoint,
              keys: { p256dh: s.p256dh, auth: s.authKey },
            },
          ],
          {
            title: data.title,
            body: data.body,
            deeplink: data.deeplink,
            sendLogId: log.id,
          },
        );

        if (result.successCount > 0) {
          await this.repo.updateSendLog(log.id, {
            deliveryStatus: "sent",
            sentAt: now,
          });
          successCount++;
        } else {
          await this.repo.updateSendLog(log.id, {
            deliveryStatus: "failed",
            ...(result.unsubscribedCount > 0
              ? { unsubscribedAt: new Date() }
              : {}),
          });
          failureCount++;
        }
      }),
    );

    return { successCount, failureCount };
  }

  async getScenarios(scope?: SerializedScope) {
    return this.repo.getAllSets(scope);
  }

  async getScenarioStats(scope?: SerializedScope) {
    return this.repo.getScenarioStats(scope);
  }

  async getScenario(id: string, scope?: SerializedScope) {
    return this.repo.getSetById(id, scope);
  }

  async createScenario(
    dto: CreateScenarioSetDto,
    userId: string,
    orgId: string | null = null,
    teamId: string | null = null,
  ) {
    try {
      return await this.repo.createSet(dto, userId, orgId, teamId);
    } catch (e) {
      throw this.mapScenarioError(e);
    }
  }

  async upsertScenario(
    id: string,
    dto: UpsertScenarioDto,
    userId: string,
    scope?: SerializedScope,
  ) {
    try {
      const scenario = await this.repo.upsertFullScenario(
        id,
        dto,
        userId,
        scope,
      );
      this.logger.log(`Upserted scenario ${id}`);
      return scenario;
    } catch (e) {
      throw this.mapScenarioError(e);
    }
  }

  // Turn low-level Prisma failures into descriptive gRPC errors so the panel
  // shows a real message instead of a generic "Internal server error".
  private mapScenarioError(e: unknown): RpcException {
    if (e instanceof RpcException) return e;
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") {
      const target = (e.meta?.target as string[] | string) ?? "";
      const onTriggers =
        (Array.isArray(target) ? target.join(",") : String(target)).includes(
          "condition",
        );
      return new RpcException({
        code: grpcStatus.INVALID_ARGUMENT,
        message: onTriggers
          ? "Duplicate trigger: this condition already has a push with the same delay. Use a different delay or condition."
          : "Duplicate rule: this day already has a push with the same time and condition.",
      });
    }
    this.logger.error(`Scenario upsert failed: ${(e as Error)?.message}`, e as any);
    return new RpcException({
      code: grpcStatus.INTERNAL,
      message: (e as Error)?.message || "Failed to save scenario",
    });
  }

  async deleteScenario(id: string, scope?: SerializedScope) {
    return this.repo.deleteSet(id, scope);
  }
}
