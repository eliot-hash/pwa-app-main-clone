import { Injectable, Logger } from "@nestjs/common";
import * as webpush from "web-push";
import { PrismaClient } from "@prisma/client";
import {
  WebPushSubscription,
  WebPushPayload,
  WebPushSendResult,
} from "../../../pwa-shared/src";
import { PUSH_TTL_SECONDS } from "./constants";

@Injectable()
export class WebPushService {
  private readonly logger = new Logger(WebPushService.name);
  private readonly prisma = new PrismaClient();

  async sendNotifications(
    pwaAppId: string,
    subscriptions: WebPushSubscription[],
    payload: WebPushPayload,
  ): Promise<WebPushSendResult> {
    const app = await this.prisma.pwaApp.findUnique({
      where: { id: pwaAppId },
      select: {
        vapidPublicKey: true,
        vapidPrivateKey: true,
        vapidSubject: true,
        iconUrl: true,
      },
    });

    if (!app?.vapidPublicKey || !app?.vapidPrivateKey) {
      throw new Error(`VAPID keys not configured for app ${pwaAppId}`);
    }

    const vapidDetails = {
      subject: app.vapidSubject || "mailto:push@app.com",
      publicKey: app.vapidPublicKey,
      privateKey: app.vapidPrivateKey,
    };

    const payloadStr = JSON.stringify({
      title: payload.title,
      body: payload.body,
      icon: payload.icon || app.iconUrl || undefined,
      deeplink: payload.deeplink || "",
      sendLogId: payload.sendLogId,
    });

    let successCount = 0;
    let failureCount = 0;
    const deadEndpoints: string[] = [];

    await Promise.all(
      subscriptions.map(async (sub) => {
        try {
          await webpush.sendNotification(sub, payloadStr, {
            vapidDetails,
            TTL: PUSH_TTL_SECONDS,
          });
          successCount++;
        } catch (err: any) {
          failureCount++;
          if (err.statusCode === 410 || err.statusCode === 404) {
            deadEndpoints.push(sub.endpoint);
          } else {
            this.logger.warn(
              `Push failed for ${sub.endpoint.slice(0, 60)}: status=${err.statusCode} body=${JSON.stringify(err.body)} message=${err.message}`,
            );
          }
        }
      }),
    );

    if (deadEndpoints.length > 0) {
      this.pruneDeadSubscriptions(deadEndpoints).catch((err) =>
        this.logger.error("Failed to prune dead subscriptions", err),
      );
    }

    return {
      successCount,
      failureCount,
      unsubscribedCount: deadEndpoints.length,
    };
  }

  private async pruneDeadSubscriptions(endpoints: string[]) {
    await this.prisma.pushSubscriber.updateMany({
      where: { endpoint: { in: endpoints } },
      data: { isActive: false, unsubscribedAt: new Date() },
    });
    this.logger.log(`Pruned ${endpoints.length} dead push subscriptions`);
  }
}
