import { ApiProperty, ApiPropertyOptional, PartialType } from "@nestjs/swagger";
import {
  IsIn,
  IsNotEmpty,
  IsObject,
  IsOptional,
  IsString,
} from "class-validator";
import { GAME_TYPE_REGISTRY } from "../../../../constants/game-type-registry";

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
