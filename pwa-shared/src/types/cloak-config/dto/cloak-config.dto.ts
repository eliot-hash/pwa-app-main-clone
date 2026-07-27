import { ApiProperty, ApiPropertyOptional, PartialType } from "@nestjs/swagger";
import {
  ArrayMinSize,
  IsArray,
  IsNotEmpty,
  IsOptional,
  IsString,
} from "class-validator";

// Simple geo cloaking configuration: a named set of allowed geolocations
// (ISO country codes). Mirrors the panel's Create/Edit Configuration form.
export class CreateCloakConfigDto {
  @ApiProperty({ example: "Tier-1 English" })
  @IsString()
  @IsNotEmpty()
  name!: string;

  @ApiProperty({
    type: [String],
    example: ["US", "CA", "GB", "AU"],
    description: "Allowed geolocations (ISO 3166-1 alpha-2 country codes)",
  })
  @IsArray()
  @ArrayMinSize(1)
  @IsString({ each: true })
  allowedGeos!: string[];
}

export class UpdateCloakConfigDto extends PartialType(CreateCloakConfigDto) {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  name?: string;
}
