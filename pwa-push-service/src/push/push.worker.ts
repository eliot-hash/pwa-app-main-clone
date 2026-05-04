import { Injectable, Logger } from '@nestjs/common';
import { FcmService } from './fcm.service';
import { PushValidatorService } from './validator.service';

@Injectable()
export class PushWorker {
  private logger = new Logger(PushWorker.name);
  constructor(
    private readonly fcmService: FcmService,
    private readonly validator: PushValidatorService,
  ) {}

  async processDispatchChunk(chunk: any[], content: any) {
    for (const sub of chunk) {
      if (this.validator.isQuietHours('UTC')) {
         this.logger.log(`Skipping ${sub.deviceId} due to quiet hours`);
         continue;
      }
      try {
        await this.fcmService.sendPushNotification(sub.fcmToken, {
          notification: {
            title: content.title,
            body: content.body,
          }
        });
      } catch(e) {
        this.logger.warn(`Failed to push to ${sub.deviceId}:`, e);
      }
    }
  }
}
