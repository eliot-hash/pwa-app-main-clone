import { ApiPropertyOptional, PartialType } from "@nestjs/swagger";
import { IsOptional, IsString } from "class-validator";
import { CreateAppDto } from "./create-app.dto";

export class UpdateAppDto extends PartialType(CreateAppDto) {
  @ApiPropertyOptional({
    description:
      "BonusPreset to attach (must belong to the actor's own campaign). " +
      "Empty string explicitly unbinds the preset (mirrors cloakId's `|| null` convention).",
  })
  @IsOptional()
  @IsString()
  bonusPresetId?: string;
}
