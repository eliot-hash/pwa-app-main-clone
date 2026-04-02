import { IsString, IsNotEmpty, IsOptional } from "class-validator";

export class PurchaseDomainDto {
  @IsString()
  @IsNotEmpty()
  hostname: string;

  @IsString()
  @IsOptional()
  pwaAppId?: string;

  @IsString()
  @IsOptional()
  ownerId?: string;
}
