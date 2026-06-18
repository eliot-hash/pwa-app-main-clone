import { IsString, IsNotEmpty, IsOptional, IsBoolean } from "class-validator";
import { ApiProperty } from "@nestjs/swagger";

export class PurchaseDomainDto {
  @ApiProperty({
    description: "Domain name to purchase",
    example: "example.com",
  })
  @IsString()
  @IsNotEmpty()
  hostname: string;

  @ApiProperty({
    description:
      "Enable automatic renewal before expiry (renewed via Namecheap by the auto-renew worker)",
    required: false,
    default: false,
  })
  @IsBoolean()
  @IsOptional()
  autoRenew?: boolean;

  @ApiProperty({
    description: "Campaign ID whose balance will be charged (CAMPAIGN scope)",
    required: false,
  })
  @IsString()
  @IsOptional()
  campaignId?: string;

  @ApiProperty({
    description: "Team ID whose balance will be charged (TEAM scope)",
    required: false,
  })
  @IsString()
  @IsOptional()
  teamId?: string;

  @ApiProperty({ required: false })
  @IsString()
  @IsOptional()
  pwaAppId?: string;

  @ApiProperty({ required: false })
  @IsString()
  @IsOptional()
  ownerId?: string;

  @ApiProperty({ required: false })
  @IsString()
  @IsOptional()
  registrantFirstName?: string;

  @ApiProperty({ required: false })
  @IsString()
  @IsOptional()
  registrantLastName?: string;

  @ApiProperty({ required: false })
  @IsString()
  @IsOptional()
  registrantAddress1?: string;

  @ApiProperty({ required: false })
  @IsString()
  @IsOptional()
  registrantCity?: string;

  @ApiProperty({ required: false })
  @IsString()
  @IsOptional()
  registrantStateProvince?: string;

  @ApiProperty({ required: false })
  @IsString()
  @IsOptional()
  registrantPostalCode?: string;

  @ApiProperty({ required: false })
  @IsString()
  @IsOptional()
  registrantCountry?: string;

  @ApiProperty({ required: false })
  @IsString()
  @IsOptional()
  registrantPhone?: string;

  @ApiProperty({ required: false })
  @IsString()
  @IsOptional()
  registrantEmailAddress?: string;
}
