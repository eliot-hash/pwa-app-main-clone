import { PartialType, ApiProperty } from "@nestjs/swagger";
import { IsOptional, IsBoolean, IsInt, Min, Max } from "class-validator";
import { CreateDomainDto } from "./create-domain.dto";

export class UpdateDomainDto extends PartialType(CreateDomainDto) {
  id: string;

  @ApiProperty({
    description:
      "Set to true to renew the domain (including expired ones) via Namecheap and charge the relevant balance",
    required: false,
    default: false,
  })
  @IsBoolean()
  @IsOptional()
  renew?: boolean;

  @ApiProperty({
    description: "Number of years to renew for when renew=true",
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
