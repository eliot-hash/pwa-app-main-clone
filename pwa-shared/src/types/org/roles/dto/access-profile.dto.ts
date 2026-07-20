import { IsEnum } from "class-validator";
import { ApiProperty } from "@nestjs/swagger";
import { ResourceAccessLevel } from "../enums/resource-access-level.enum";

export class AccessProfileDto {
  @ApiProperty({ enum: ResourceAccessLevel, description: "PWA access level" })
  @IsEnum(ResourceAccessLevel)
  pwaAccess: ResourceAccessLevel;

  @ApiProperty({ enum: ResourceAccessLevel, description: "Pushes access level" })
  @IsEnum(ResourceAccessLevel)
  pushesAccess: ResourceAccessLevel;

  @ApiProperty({
    enum: ResourceAccessLevel,
    description: "Domains access level",
  })
  @IsEnum(ResourceAccessLevel)
  domainsAccess: ResourceAccessLevel;

  @ApiProperty({ enum: ResourceAccessLevel, description: "Users access level" })
  @IsEnum(ResourceAccessLevel)
  usersAccess: ResourceAccessLevel;

  @ApiProperty({ enum: ResourceAccessLevel, description: "Tokens access level" })
  @IsEnum(ResourceAccessLevel)
  tokensAccess: ResourceAccessLevel;

  @ApiProperty({
    enum: ResourceAccessLevel,
    description: "Billing access level",
  })
  @IsEnum(ResourceAccessLevel)
  billingAccess: ResourceAccessLevel;

  @ApiProperty({
    enum: ResourceAccessLevel,
    description: "PWA templates access level",
  })
  @IsEnum(ResourceAccessLevel)
  templatesAccess: ResourceAccessLevel;
}
