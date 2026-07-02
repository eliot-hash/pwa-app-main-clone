import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";
import { IsNotEmpty, IsOptional, IsString, MinLength } from "class-validator";

export class SetPasswordDto {
  @ApiPropertyOptional({ example: "CurrentP@ss123" })
  @IsOptional()
  @IsString()
  @MinLength(8)
  currentPassword?: string;

  @ApiProperty({ example: "NewSecureP@ss123" })
  @IsNotEmpty()
  @IsString()
  @MinLength(8)
  newPassword!: string;
}
