import { IsString, IsNotEmpty, IsOptional } from "class-validator";
import { ApiProperty } from "@nestjs/swagger";

export class PurchaseDomainDto {
  @ApiProperty({ description: "Domain name to purchase", example: "example.com" })
  @IsString()
  @IsNotEmpty()
  hostname: string;

  @ApiProperty({ description: "ID of the PWA app to link", required: false })
  @IsString()
  @IsOptional()
  pwaAppId?: string;

  @ApiProperty({ description: "ID of the owner of the domain", required: false })
  @IsString()
  @IsOptional()
  ownerId?: string;
}
