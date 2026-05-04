import { Injectable } from '@nestjs/common';

@Injectable()
export class PushValidatorService {
  validateCampaign(campaignData: any) {
    if (!campaignData.campaignId) {
      throw new Error('Invalid campaign: missing mandatory fields.');
    }
    return true;
  }
  
  isQuietHours(timezone: string = 'UTC') {
    const hour = new Date().getUTCHours();
    return hour >= 22 || hour < 8;
  }
}
