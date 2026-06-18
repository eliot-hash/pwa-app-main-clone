import { IsString, IsOptional, IsInt, Min, Max } from "class-validator";
import { ApiProperty } from "@nestjs/swagger";

export class RenewDomainDto {
  @ApiProperty({
    description: "Number of years to renew the domain for",
    required: false,
    default: 1,
    minimum: 1,
    maximum: 10,
  })
  @IsInt()
  @Min(1)
  @Max(10)
  @IsOptional()
  years?: number;
}

export class RenewDomainRequestDto extends RenewDomainDto {
  @ApiProperty({ description: "Domain ID to renew" })
  @IsString()
  id: string;

  @ApiProperty({ required: false })
  @IsString()
  @IsOptional()
  campaignId?: string;

  @ApiProperty({ required: false })
  @IsString()
  @IsOptional()
  teamId?: string;
}
