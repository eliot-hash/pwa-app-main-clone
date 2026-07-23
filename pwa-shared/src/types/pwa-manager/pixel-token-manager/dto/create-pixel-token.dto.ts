import { ApiProperty } from "@nestjs/swagger";
import {
  IsNotEmpty,
  IsNumberString,
  IsOptional,
  IsString,
} from "class-validator";

export class CreatePixelTokenDto {
  @ApiProperty({ example: "1326814832983541", description: "Facebook Pixel ID" })
  @IsNumberString()
  @IsNotEmpty()
  pixelId!: string;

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
