import { IsString } from 'class-validator'

export class RunCampaignDispatchDto {
  @IsString()
  campaignId!: string
}
