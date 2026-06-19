import { ApiProperty, OmitType, PartialType } from "@nestjs/swagger";
import { IsNotEmpty, IsOptional, IsString } from "class-validator";

export class CreatePixelTokenDto {
  @IsString()
  @IsNotEmpty()
  id!: string;

  @ApiProperty({ example: "EAA..." })
  @IsString()
  @IsNotEmpty()
  token!: string;

  @ApiProperty({ example: "Main pixel for FB", required: false })
  @IsOptional()
  @IsString()
  description?: string;

  ownerId!: string;
  campaignId?: string;
  teamId?: string;
}
