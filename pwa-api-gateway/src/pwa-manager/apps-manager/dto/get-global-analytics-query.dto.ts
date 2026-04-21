import { IsDateString, IsOptional, IsString } from "class-validator";
import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";

export class GetGlobalAnalyticsQueryDto {
  @ApiProperty({ example: "2026-04-01" })
  @IsDateString()
  from: string;

  @ApiProperty({ example: "2026-04-21" })
  @IsDateString()
  to: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  pwaAppId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  campaignId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  teamId?: string;
}
