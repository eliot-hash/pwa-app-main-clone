import { IsString, IsNotEmpty, IsOptional } from "class-validator";
import { ApiProperty } from "@nestjs/swagger";

export class PurchaseDomainDto {
  @ApiProperty({ description: "Domain name to purchase", example: "example.com" })
  @IsString()
  @IsNotEmpty()
  hostname: string;
}
