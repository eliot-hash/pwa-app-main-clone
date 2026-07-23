import { ApiPropertyOptional } from "@nestjs/swagger";
import { IsObject, IsOptional } from "class-validator";

export type SlotOverride =
  | { source: "custom"; url: string }
  | { source: "preset"; presetId: string };

export class UpsertPwaBonusDto {
  @ApiPropertyOptional({
    description:
      "Opaque mechanics blob, shape defined by GAME_TYPE_REGISTRY[gameType].specificSchema",
  })
  @IsObject()
  config!: unknown;

  @ApiPropertyOptional({
    description:
      "Record<slotName, SlotOverride>, keys validated against the game type's assetSlots",
  })
  @IsOptional()
  @IsObject()
  assetOverrides?: Record<string, SlotOverride>;
}
