import { ApiProperty } from "@nestjs/swagger";
import { IsString, IsOptional, IsEnum } from "class-validator";
import { PwaAppStatus } from "../enum/pwa-status.enum";

export class PwaAppFiltersQueryDto {
  @ApiProperty({
    required: false,
    description: "Search across name and domain (case-insensitive)",
  })
  @IsOptional()
  @IsString()
  search?: string;

  @ApiProperty({ required: false, description: "Filter by PWA name (case-insensitive contains)" })
  @IsOptional()
  @IsString()
  name?: string;

  @ApiProperty({ required: false, description: "Filter by domain hostname (case-insensitive contains)" })
  @IsOptional()
  @IsString()
  domain?: string;

  @ApiProperty({
    required: false,
    enum: PwaAppStatus,
    description: "Filter by app status",
  })
  @IsOptional()
  @IsEnum(PwaAppStatus)
  status?: PwaAppStatus;

  @ApiProperty({ required: false, description: "Filter by campaign ID" })
  @IsOptional()
  @IsString()
  campaignId?: string;

  @ApiProperty({ required: false, description: "Filter by owner name" })
  @IsOptional()
  @IsString()
  ownerName?: string;

  @ApiProperty({ required: false, description: "Filter by campaign name" })
  @IsOptional()
  @IsString()
  campaignName?: string;

  @ApiProperty({ required: false, description: "Filter by team name" })
  @IsOptional()
  @IsString()
  teamName?: string;

  @ApiProperty({ required: false, description: "Filter by owner ID" })
  @IsOptional()
  @IsString()
  ownerId?: string;

  @ApiProperty({ required: false, description: "Analytics from date (ISO 8601, e.g. 2026-04-01)" })
  @IsOptional()
  @IsString()
  from?: string;

  @ApiProperty({ required: false, description: "Analytics to date (ISO 8601, e.g. 2026-04-30)" })
  @IsOptional()
  @IsString()
  to?: string;
}
