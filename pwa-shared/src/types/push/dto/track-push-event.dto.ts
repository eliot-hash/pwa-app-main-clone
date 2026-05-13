import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsString, IsNotEmpty, IsOptional, IsBoolean, IsIn } from 'class-validator';

export class TrackPushEventDto {
  @ApiProperty() @IsString() @IsNotEmpty() sendLogId!: string;
  @ApiProperty({ enum: ['opened', 'clicked', 'converted'] })
  @IsIn(['opened', 'clicked', 'converted'])
  eventType!: 'opened' | 'clicked' | 'converted';
}

export class UpdateSubscriberStateDto {
  @ApiProperty() @IsString() @IsNotEmpty() sessionId!: string;
  @ApiProperty() @IsString() @IsNotEmpty() pwaAppId!: string;
  @ApiPropertyOptional() @IsBoolean() @IsOptional() hasInstall?: boolean;
  @ApiPropertyOptional() @IsBoolean() @IsOptional() hasRegistration?: boolean;
  @ApiPropertyOptional() @IsBoolean() @IsOptional() hasDeposit?: boolean;
}
