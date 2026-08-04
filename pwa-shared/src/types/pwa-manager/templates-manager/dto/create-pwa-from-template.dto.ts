import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";
import {
  IsArray,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
} from "class-validator";

// Per-PWA fields supplied when materializing a PwaApp from a template.
// Everything else (listing content) is inherited from the template config.
export class CreatePwaFromTemplateDto {
  @ApiProperty({ description: "Template id" })
  @IsUUID()
  @IsNotEmpty()
  templateId!: string;

  @ApiProperty({ description: "Domain the PWA is served on" })
  @IsString()
  @IsNotEmpty()
  domainId!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  destinationUrl?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  productUrl?: string;

  @ApiPropertyOptional({ description: "Push scenario set for this PWA" })
  @IsOptional()
  @IsString()
  pushScenarioId?: string;

  @ApiPropertyOptional({
    description: "Cloak config (geo cloaking) selected for this PWA at create time",
  })
  @IsOptional()
  @IsString()
  cloakConfigId?: string;

  @ApiPropertyOptional({ type: [String], description: "Override template geos" })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  geos?: string[];
}
