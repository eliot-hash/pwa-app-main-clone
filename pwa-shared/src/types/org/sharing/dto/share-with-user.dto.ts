import { IsUUID, IsDateString, IsOptional, ValidateNested } from "class-validator";
import { Type } from "class-transformer";
import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";
import { CrudRulesDto } from "./crud-rules.dto";
import { CrudRulesInput } from "../enums/access.enum";

export class ShareWithUserDto {
  @ApiProperty({
    description: "UUID робочого об'єкту, до якого надається доступ",
    example: "123e4567-e89b-12d3-a456-426614174000",
  })
  @IsUUID()
  workingObjectId!: string;

  @ApiProperty({
    description: "UUID профілю користувача, якому надається доступ",
    example: "a0eebc99-9c0b-4ef8-bb6d-6bb9bd380a11",
  })
  @IsUUID()
  targetUserProfileId!: string;

  @ApiProperty({ type: CrudRulesDto })
  @ValidateNested()
  @Type(() => CrudRulesDto)
  crudRules!: CrudRulesInput;

  @ApiProperty({
    description: "UUID профілю користувача, який ініціював шаринг",
    example: "c8eebc99-9c0b-4ef8-bb6d-6bb9bd380c33",
  })
  @IsUUID()
  createdByUserProfileId!: string;

  @ApiPropertyOptional({
    description: "Дата закінчення доступу (ISO 8601). Якщо не вказано — доступ безстроковий.",
    example: "2025-12-31T23:59:59Z",
  })
  @IsOptional()
  @IsDateString()
  expiresAt?: string;
}
