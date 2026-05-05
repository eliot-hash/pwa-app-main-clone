import { IsString, IsInt, IsOptional, IsDateString, ValidateNested } from "class-validator";
import { Type } from "class-transformer";
import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";
import { CrudRulesDto } from "./crud-rules.dto";
import { CrudRulesInput } from "../enums/access.enum";

export class ShareWithRoleDto {
  @ApiProperty()
  @IsString()
  workingObjectId!: string;

  @ApiProperty({ description: "Integer ID of the recipient Role" })
  @IsInt()
  roleId!: number;

  @ApiProperty({ type: CrudRulesDto })
  @ValidateNested()
  @Type(() => CrudRulesDto)
  crudRules!: CrudRulesInput;

  @ApiPropertyOptional({ description: "If shared by a user in Campaign context" })
  @IsOptional()
  @IsString()
  createdByCampaignUserId?: string;

  @ApiPropertyOptional({ description: "If shared by a user in Team context" })
  @IsOptional()
  @IsString()
  createdByTeamUserId?: string;

  @ApiPropertyOptional({ example: "2025-12-31T23:59:59Z" })
  @IsOptional()
  @IsDateString()
  expiresAt?: string;
}
