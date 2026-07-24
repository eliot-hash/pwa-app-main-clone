import { ApiProperty, ApiPropertyOptional, PartialType } from "@nestjs/swagger";
import {
  IsArray,
  IsBoolean,
  IsIn,
  IsNotEmpty,
  IsObject,
  IsOptional,
  IsString,
  ValidateNested,
} from "class-validator";
import { Type } from "class-transformer";
import { GAME_TYPE_REGISTRY } from "../../../../constants/game-type-registry";

export class BonusPresetContentDto {
  @ApiProperty({ example: "en", description: "BCP-47 primary subtag" })
  @IsString()
  @IsNotEmpty()
  locale!: string;

  @ApiPropertyOptional({ default: false })
  @IsOptional()
  @IsBoolean()
  isDefault?: boolean;

  @ApiPropertyOptional({
    description:
      "Opaque per-locale bonus content, shape defined by GAME_TYPE_REGISTRY[gameType].specificContentSchema",
  })
  @IsOptional()
  bonus?: unknown;
}

export class CreateBonusPresetDto {
  @ApiProperty({ example: "Classic Wheel" })
  @IsString()
  @IsNotEmpty()
  name!: string;

  @ApiProperty({
    example: "WHEEL",
    description: "Discriminator — must exist in GAME_TYPE_REGISTRY",
  })
  @IsString()
  @IsIn(Object.keys(GAME_TYPE_REGISTRY))
  gameType!: string;

  @ApiProperty({
    description:
      "Record<slotName, url|null> — keys must match GAME_TYPE_REGISTRY[gameType].assetSlots exactly",
    example: { background: "https://cdn.example.com/bg.png" },
  })
  @IsObject()
  assetSlots!: Record<string, string | null>;

  @ApiPropertyOptional({
    description:
      "Opaque mechanics blob, shape defined by GAME_TYPE_REGISTRY[gameType].specificSchema. " +
      "Never merged with contents[].bonus (that's per-locale content).",
  })
  @IsOptional()
  config?: unknown;

  @ApiPropertyOptional({
    type: [BonusPresetContentDto],
    description:
      "Per-locale content variants. Exactly one should be isDefault — that locale becomes mainLocale.",
  })
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => BonusPresetContentDto)
  contents?: BonusPresetContentDto[];
}

export class UpdateBonusPresetDto extends PartialType(CreateBonusPresetDto) {}

export class DuplicateBonusPresetDto {
  @ApiPropertyOptional({
    description: "Preset id to duplicate (also taken from the URL param)",
  })
  @IsOptional()
  @IsString()
  id?: string;
}
