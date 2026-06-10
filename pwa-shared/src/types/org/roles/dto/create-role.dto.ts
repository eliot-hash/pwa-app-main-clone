import {
  IsString,
  IsNotEmpty,
  ValidateNested,
  IsOptional,
  IsBoolean,
} from "class-validator";
import { Type } from "class-transformer";
import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";
import { AccessProfileDto } from "./access-profile.dto";

export class CreateRoleDto {
  @ApiProperty({ example: "Admin", description: "The name of the role" })
  @IsNotEmpty()
  @IsString()
  name: string;

  @ApiPropertyOptional({
    example: "Administrator role with full access",
    description: "A description of the role",
  })
  @IsOptional()
  @IsString()
  description?: string;

  @ApiPropertyOptional({
    type: () => AccessProfileDto,
    description:
      "Access profile for the role. If omitted, RoleAccessProfile model defaults are applied. If provided, all 7 resource fields are required.",
  })
  @IsOptional()
  @ValidateNested()
  @Type(() => AccessProfileDto)
  accessProfile?: AccessProfileDto;

  @ApiPropertyOptional({
    description:
      "Protected role flag. Reserved for system role seeding — regular clients cannot set this to true.",
  })
  @IsOptional()
  @IsBoolean()
  isProtected?: boolean;
}
