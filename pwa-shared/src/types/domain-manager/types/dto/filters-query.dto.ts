import { IsOptional, IsString, IsUUID } from "class-validator";
import { ApiPropertyOptional } from "@nestjs/swagger";

export class DomainFilterQueryDto {
  @ApiPropertyOptional({ description: "Search by part of the hostname" })
  @IsOptional()
  @IsString()
  search?: string;

  @ApiPropertyOptional({ description: "Filter by PWA App ID" })
  @IsOptional()
  @IsUUID()
  pwaAppId?: string;

  @ApiPropertyOptional({ description: "Filter by status (SYSTEM only)" })
  @IsOptional()
  @IsString()
  status?: string;
}
