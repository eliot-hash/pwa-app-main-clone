import { Injectable, OnModuleInit } from '@nestjs/common';
import * as admin from 'firebase-admin';

@Injectable()
export class FcmService implements OnModuleInit {
  onModuleInit() {
    if (!admin.apps.length) {
      try {
        admin.initializeApp({
          credential: admin.credential.applicationDefault(),
        });
      } catch (err) {
        console.warn('FCM Admin initialization failed, check credentials:', err);
      }
    }
  }

  async sendPushNotification(fcmToken: string, payload: any) {
    return admin.messaging().send({
      token: fcmToken,
      ...payload
    });
  }
}
