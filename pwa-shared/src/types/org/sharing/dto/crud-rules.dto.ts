import { IsBoolean } from "class-validator";
import { ApiProperty } from "@nestjs/swagger";
import { CrudRulesInput } from "../enums/access.enum";

export class CrudRulesDto implements CrudRulesInput {
  @ApiProperty()
  @IsBoolean()
  read!: boolean;

  @ApiProperty()
  @IsBoolean()
  update!: boolean;

  @ApiProperty()
  @IsBoolean()
  delete!: boolean;

  @ApiProperty()
  @IsBoolean()
  create!: boolean;
}
