import { ApiProperty, ApiPropertyOptional, PartialType } from "@nestjs/swagger";
import { Type } from "class-transformer";
import {
  IsEnum,
  IsNotEmpty,
  IsOptional,
  IsString,
  ValidateNested,
} from "class-validator";
import { TemplateStatus } from "../enums/template-status.enum";
import { TemplateConfigDto } from "./template-config.dto";

export class CreateTemplateDto {
  @ApiProperty({ example: "Classic Casino" })
  @IsString()
  @IsNotEmpty()
  name!: string;

  @ApiPropertyOptional({ enum: TemplateStatus, default: TemplateStatus.Draft })
  @IsOptional()
  @IsEnum(TemplateStatus)
  status?: TemplateStatus;

  @ApiProperty({ type: TemplateConfigDto })
  @ValidateNested()
  @Type(() => TemplateConfigDto)
  config!: TemplateConfigDto;
}

export class UpdateTemplateDto extends PartialType(CreateTemplateDto) {}
