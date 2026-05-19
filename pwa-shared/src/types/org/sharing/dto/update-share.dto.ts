import { IsUUID, IsEnum, ValidateNested } from "class-validator";
import { Type } from "class-transformer";
import { ApiProperty } from "@nestjs/swagger";
import { CrudRulesDto } from "./crud-rules.dto";
import { CrudRulesInput, ShareType } from "../enums/access.enum";

export class UpdateShareDto {
  @ApiProperty({ description: "UUID of the share to update" })
  @IsUUID()
  shareId!: string;

  @ApiProperty({ enum: ShareType, description: "Type of share: ROLE or USER" })
  @IsEnum(ShareType)
  type!: ShareType;

  @ApiProperty({ type: CrudRulesDto })
  @ValidateNested()
  @Type(() => CrudRulesDto)
  crudRules!: CrudRulesInput;
}
