import { IsInt, IsNotEmpty, IsOptional, IsString, Max, Min } from "class-validator";
import { Type } from "class-transformer";
import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";

export class CreateInviteDto {
  @ApiProperty({
    description: "ID of the role the invited user will receive",
    example: 42,
  })
  @Type(() => Number)
  @IsInt()
  roleId!: number;

  @ApiProperty({
    description: "ID of the team the invited user will join",
    example: "d290f1ee-6c54-4b01-90e6-d701748f0851",
  })
  @IsString()
  @IsNotEmpty()
  teamId!: string;

  @ApiPropertyOptional({
    description: "How many times the invite link can be used (default 1, max 10)",
    example: 1,
    minimum: 1,
    maximum: 10,
    default: 1,
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1, { message: "maxUses must be >= 1" })
  @Max(10, { message: "maxUses must be <= 10" })
  maxUses?: number;
}
