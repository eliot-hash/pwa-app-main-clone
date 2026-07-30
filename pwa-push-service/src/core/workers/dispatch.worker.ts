import { Processor, WorkerHost } from "@nestjs/bullmq";
import { Job } from "bullmq";
import { Injectable, Logger } from "@nestjs/common";
import { PrismaClient } from "@prisma/client";
import { InjectQueue } from "@nestjs/bullmq";
import { Queue } from "bullmq";
import {
  QUEUE_SCENARIO_DISPATCH,
  QUEUE_PUSH_DELIVERY,
  DAILY_PUSH_LIMIT,
} from "../constants";
import {
  DispatchJobPayload,
  ScenarioDeliveryPayload,
} from "../../../../pwa-shared/src";
import { ScenarioRepository } from "../scenario.repository";
import { pickTranslation } from "../i18n";
import { pickWeighted } from "../../../../pwa-shared/src";

@Processor(QUEUE_SCENARIO_DISPATCH)
@Injectable()
export class DispatchWorker extends WorkerHost {
  private readonly logger = new Logger(DispatchWorker.name);
  private prisma = new PrismaClient();

  constructor(
    private readonly repo: ScenarioRepository,
    @InjectQueue(QUEUE_PUSH_DELIVERY) private deliveryQueue: Queue,
  ) {
    super();
  }

  async process(job: Job<DispatchJobPayload>) {
    const { subscriber, scheduledForUtc, dayOfWeek, timeLocal } = job.data;

    // Daily cap
    const count = await this.repo.getDailyLogCount(
      subscriber.subscriberId,
      new Date(scheduledForUtc),
    );
    if (count >= DAILY_PUSH_LIMIT) return;

    // Resolve the scheduled push config. If a push split assigned this
    // subscriber a specific scenario set, use it; otherwise fall back to the
    // PWA's default pushConfig.
    const set = subscriber.assignedScenarioSetId
      ? await this.repo.getScenarioSetById(
          subscriber.assignedScenarioSetId,
          "schedule",
        )
      : await this.repo.getPwaScenarioSet(subscriber.pwaAppId, "schedule");
    if (!set) return;

    const slot = set.slots.find((s: any) => s.dayOfWeek === dayOfWeek);
    if (!slot || !slot.rules.length) return;

    const condition = this.resolveCondition(subscriber);
    if (!condition) return;

    const rule = slot.rules.find(
      (r: any) => r.conditionType === condition && r.timeLocal === timeLocal,
    );
    if (!rule) return;

    // Split push: deterministic weighted branch per subscriber (same math as
    // the PWA push split, keyed by endpoint) — one variant is a plain push.
    const variant = pickWeighted(subscriber.endpoint, rule.variants ?? []);
    if (!variant) return;

    // Backend picks the localization: subscriber language, else the default.
    const translation = pickTranslation(variant.translations, subscriber.lang);
    if (!translation) return;
    const lang = translation.language;

    const pwaApp = await this.prisma.pwaApp.findUnique({
      where: { id: subscriber.pwaAppId },
      select: { name: true, destinationUrl: true, productUrl: true },
    });
    const resolvedTitle = translation.titleTemplate.replace(
      /{pwa_name}/g,
      pwaApp?.name || "",
    );
    const resolvedBody = translation.bodyTemplate.replace(
      /{pwa_name}/g,
      pwaApp?.name || "",
    );

    // Deeplink: no reg → destinationUrl, else → productUrl
    const deeplink = !subscriber.hasRegistration
      ? pwaApp?.destinationUrl || ""
      : pwaApp?.productUrl || "";

    const log = await this.repo.createSendLog({
      subscriberId: subscriber.subscriberId,
      scenarioSetId: set.id,
      slotId: slot.id,
      ruleId: rule.id,
      ruleVariantId: variant.id,
      pwaAppId: subscriber.pwaAppId,
      geo: subscriber.geo,
      language: lang,
      conditionType: condition,
      scheduledForUtc: new Date(scheduledForUtc),
    });

    const payload: ScenarioDeliveryPayload = {
      subscriberId: subscriber.subscriberId,
      pwaAppId: subscriber.pwaAppId,
      endpoint: subscriber.endpoint,
      p256dh: subscriber.p256dh,
      authKey: subscriber.authKey,
      scenarioSetId: set.id,
      slotId: slot.id,
      ruleId: rule.id,
      ruleVariantId: variant.id,
      conditionType: condition,
      title: resolvedTitle,
      body: resolvedBody,
      lang,
      geo: subscriber.geo,
      scheduledForUtc,
      deeplink,
      sendLogId: log.id,
    };

    await this.deliveryQueue.add("deliver", payload, {
      removeOnComplete: 500,
      removeOnFail: 100,
    });
  }

  private resolveCondition(
    sub: DispatchJobPayload["subscriber"],
  ): string | null {
    if (!sub.hasInstall) return null;
    if (sub.hasInstall && !sub.hasRegistration) return "install_no_reg";
    if (sub.hasRegistration && !sub.hasDeposit) return "reg_no_dep";
    if (sub.hasDeposit) return "dep_exists";
    return null;
  }
}
