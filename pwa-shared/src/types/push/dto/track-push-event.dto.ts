import { IsString, IsIn } from 'class-validator'

export class TrackPushEventDto {
  @IsString()
  campaignId!: string

  @IsIn(['sent', 'delivered', 'opened', 'clicked', 'dismissed', 'converted'])
  eventType!: 'sent' | 'delivered' | 'opened' | 'clicked' | 'dismissed' | 'converted'
}
