import { IsNotEmpty, IsString } from "class-validator";
import { ApiProperty } from "@nestjs/swagger";

export class ConsumeInviteDto {
  @ApiProperty({
    description: "Invite token (64-char hex)",
    example: "a3f1...",
  })
  @IsString()
  @IsNotEmpty()
  token!: string;

  @ApiProperty({
    description: "ID of the user profile consuming the invite",
    example: "a0eebc99-9c0b-4ef8-bb6d-6bb9bd380a11",
  })
  @IsString()
  @IsNotEmpty()
  userId!: string;
}
