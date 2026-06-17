import { IsString, IsUUID, Matches, IsOptional, IsBoolean } from "class-validator";
import { ApiProperty } from "@nestjs/swagger";

export class CreateDomainDto {
  @ApiProperty({
    description: "Domain name (without protocol)",
    example: "shop.example.com",
  })
  @IsString()
  @Matches(
    /^(?!:\/\/)([a-zA-Z0-9-_]+\.)*[a-zA-Z0-9][a-zA-Z0-9-_]+\.[a-zA-Z]{2,11}?$/,
    {
      message: "Invalid hostname format",
    },
  )
  hostname: string;

  @ApiProperty({
    description: "Enable automatic renewal of the domain before expiry",
    required: false,
    default: false,
  })
  @IsBoolean()
  @IsOptional()
  autoRenew?: boolean;
}
