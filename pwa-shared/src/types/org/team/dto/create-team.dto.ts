import {
  IsString,
  IsUUID,
  IsOptional,
  Length,
  IsNotEmpty,
} from "class-validator";
import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";

export class CreateTeamDto {
  @ApiProperty({
    description: "Team name (3 to 50 characters)",
    example: "Alpha Squad",
    minLength: 3,
    maxLength: 50,
  })
  @IsString()
  @Length(3, 50)
  name!: string;

  @ApiProperty({
    description: "UUID of the campaign the team will be linked to",
    example: "d290f1ee-6c54-4b01-90e6-d701748f0851",
  })
  @IsString()
  @IsNotEmpty()
  campaignId!: string;

  @ApiPropertyOptional({
    description:
      "UUID of the user to be assigned as lead (optional on creation)",
    example: "a0eebc99-9c0b-4ef8-bb6d-6bb9bd380a11",
  })
  @IsOptional()
  leadId?: string;
}
