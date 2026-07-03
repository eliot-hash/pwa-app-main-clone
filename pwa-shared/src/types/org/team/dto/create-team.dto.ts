import { IsString, Length, IsNotEmpty } from "class-validator";
import { ApiProperty } from "@nestjs/swagger";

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
}
