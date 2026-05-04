import { Injectable } from '@nestjs/common';
import { PrismaClient, PushSegment } from '@prisma/client';

@Injectable()
export class SegmentFilteringEngine {
  private prisma: PrismaClient;

  constructor() {
    this.prisma = new PrismaClient();
  }

  async buildSubscriberQuery(appId: string, segments: PushSegment[]) {
    const OR = segments.map((segment) => {
      const match: any = { pwaAppId: appId };
      
      if (segment.languages && segment.languages.length > 0) {
        match.locale = { in: segment.languages };
      }
      if (segment.devices && segment.devices.length > 0) {
        match.deviceOs = { in: segment.devices };
      }
      if (segment.lastSeenDays) {
        const threshold = new Date();
        threshold.setDate(threshold.getDate() - segment.lastSeenDays);
        match.lastSeenAt = { gte: threshold };
      }
      if (segment.customIds && segment.customIds.length > 0) {
        match.deviceId = { in: segment.customIds };
      }
      
      return match;
    });

    if (OR.length === 0) {
      return { pwaAppId: appId }; 
    }

    return { OR };
  }
}
