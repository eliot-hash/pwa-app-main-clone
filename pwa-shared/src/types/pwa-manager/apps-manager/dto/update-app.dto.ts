import { ApiPropertyOptional, PartialType } from "@nestjs/swagger";
import { IsOptional, IsString, ValidateNested } from "class-validator";
import { Type } from "class-transformer";
import { CreateAppDto } from "./create-app.dto";
import { UpsertPwaBonusDto } from "../../bonus-preset/dto/pwa-bonus.dto";

export class UpdateAppDto extends PartialType(CreateAppDto) {
  @ApiPropertyOptional({
    description:
      "BonusPreset to attach (must belong to the actor's own campaign). " +
      "Empty string explicitly unbinds the preset (mirrors cloakId's `|| null` convention).",
  })
  @IsOptional()
  @IsString()
  bonusPresetId?: string;

  @ApiPropertyOptional({
    description:
      "PwaBonus upsert payload (mechanics/config + assetOverrides). Never merged with `bonus` on translations[] (that's PwaContent.bonus, per-locale content).",
    type: UpsertPwaBonusDto,
  })
  @IsOptional()
  @ValidateNested()
  @Type(() => UpsertPwaBonusDto)
  bonus?: UpsertPwaBonusDto;
}
