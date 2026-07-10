import { Processor, WorkerHost } from "@nestjs/bullmq";
import { Job } from "bullmq";
import { Injectable, Logger } from "@nestjs/common";
import { WebPushService } from "../web-push.service";
import { ScenarioRepository } from "../scenario.repository";
import { QUEUE_PUSH_DELIVERY } from "../constants";

interface DeliveryJob {
  subscriberId: string;
  pwaAppId: string;
  endpoint: string;
  p256dh: string;
  authKey: string;
  title: string;
  body: string;
  deeplink?: string;
  sendLogId: string;
}

@Processor(QUEUE_PUSH_DELIVERY)
@Injectable()
export class DeliveryWorker extends WorkerHost {
  private readonly logger = new Logger(DeliveryWorker.name);

  constructor(
    private readonly webPushService: WebPushService,
    private readonly repo: ScenarioRepository,
  ) {
    super();
  }

  async process(job: Job<DeliveryJob>) {
    const {
      pwaAppId,
      endpoint,
      p256dh,
      authKey,
      title,
      body,
      deeplink,
      sendLogId,
    } = job.data;

    try {
      const result = await this.webPushService.sendNotifications(
        pwaAppId,
        [{ endpoint, keys: { p256dh, auth: authKey } }],
        { title, body, deeplink, sendLogId },
      );

      if (result.successCount > 0) {
        await this.repo.updateSendLog(sendLogId, {
          deliveryStatus: "sent",
          sentAt: new Date(),
        });
      } else {
        await this.repo.updateSendLog(sendLogId, {
          deliveryStatus: "failed",
          ...(result.unsubscribedCount > 0
            ? { unsubscribedAt: new Date() }
            : {}),
        });
      }
    } catch (e) {
      this.logger.error(`Delivery failed for log ${sendLogId}:`, e);
      await this.repo.updateSendLog(sendLogId, { deliveryStatus: "failed" });
      throw e;
    }
  }
}
