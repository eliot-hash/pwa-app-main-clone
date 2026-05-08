import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class TrackPushEventDto {
  @ApiProperty() sendLogId!: string;
  @ApiProperty({ enum: ['opened', 'clicked', 'converted'] }) eventType!: 'opened' | 'clicked' | 'converted';
}

export class UpdateSubscriberStateDto {
  @ApiProperty() sessionId!: string;
  @ApiProperty() pwaAppId!: string;
  @ApiPropertyOptional() hasInstall?: boolean;
  @ApiPropertyOptional() hasRegistration?: boolean;
  @ApiPropertyOptional() hasDeposit?: boolean;
}
