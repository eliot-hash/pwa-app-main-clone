import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsString, IsOptional, IsDateString } from 'class-validator';

export class GetPushAnalyticsDto {
  @ApiPropertyOptional({ description: 'Filter by PWA App ID' })
  @IsString()
  @IsOptional()
  pwaAppId?: string;

  @ApiPropertyOptional({ description: 'Filter by Geo' })
  @IsString()
  @IsOptional()
  geo?: string;

  @ApiPropertyOptional({ description: 'Start date (ISO)' })
  @IsDateString()
  @IsOptional()
  startDate?: string;

  @ApiPropertyOptional({ description: 'End date (ISO)' })
  @IsDateString()
  @IsOptional()
  endDate?: string;
}

export class PushAnalyticsResponse {
  @ApiProperty() totalSent!: number;
  @ApiProperty() totalOpened!: number;
  @ApiProperty() totalClicked!: number;
  @ApiProperty() totalConverted!: number;
  
  @ApiProperty({ description: 'Click-through rate (%)' })
  @ApiProperty() ctr!: number;

  @ApiProperty({ description: 'Open rate (%)' })
  @ApiProperty() openRate!: number;
}
