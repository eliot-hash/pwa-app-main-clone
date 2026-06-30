import { IsOptional, IsString, IsUUID } from "class-validator";
import { ApiPropertyOptional } from "@nestjs/swagger";

export class TeamFilterQueryDto {
  @ApiPropertyOptional({
    description: "Search by team name (partial match)",
    example: "Alpha",
  })
  @IsOptional()
  @IsString()
  search?: string;

  @ApiPropertyOptional({
    description: "Filter by campaign ID (UUID)",
    example: "d290f1ee-6c54-4b01-90e6-d701748f0851",
  })
  @IsOptional()
  @IsUUID("4", { message: "Invalid Team ID" })
  campaignId?: string;
}
