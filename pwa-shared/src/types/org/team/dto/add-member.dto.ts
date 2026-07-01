import { IsInt, IsOptional, IsUUID } from "class-validator";
import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";

export class AddMemberDto {
  @ApiProperty({
    description: "UUID of the team the member is being added to",
    example: "d290f1ee-6c54-4b01-90e6-d701748f0851",
  })
  @IsUUID("4", { message: "Invalid Team ID" })
  teamId!: string;

  @ApiProperty({
    description: "UUID of the user to add — must currently have no team",
    example: "a0eebc99-9c0b-4ef8-bb6d-6bb9bd380a11",
  })
  @IsUUID("4", { message: "Invalid User ID" })
  userId!: string;

  @ApiPropertyOptional({
    description: "Role to assign in the team (defaults to Media Buyer)",
    example: 42,
  })
  @IsOptional()
  @IsInt()
  roleId?: number;
}
