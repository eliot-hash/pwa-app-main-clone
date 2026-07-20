import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";
import { IsEnum, IsNotEmpty, IsOptional, IsString, IsUUID } from "class-validator";
import { TemplateStatus } from "../enums/template-status.enum";

// Snapshot an existing PWA's store listing into a reusable template.
export class CreateTemplateFromPwaDto {
  @ApiProperty({ description: "Source PWA app id" })
  @IsUUID()
  @IsNotEmpty()
  pwaAppId!: string;

  @ApiProperty({ example: "Quanti — Casino" })
  @IsString()
  @IsNotEmpty()
  name!: string;

  @ApiPropertyOptional({ enum: TemplateStatus, default: TemplateStatus.Draft })
  @IsOptional()
  @IsEnum(TemplateStatus)
  status?: TemplateStatus;
}
