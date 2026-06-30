import { IsEmail, IsNotEmpty, IsString, MinLength } from "class-validator";
import { ApiProperty } from "@nestjs/swagger";

export class CompleteInviteRegistrationDto {
  @ApiProperty({
    description: "Invite token (64-char hex)",
    example: "a3f1...",
  })
  @IsString()
  @IsNotEmpty()
  token!: string;

  @ApiProperty({
    description: "Email of the user completing the invite registration",
    example: "newbie@example.com",
  })
  @IsEmail()
  email!: string;

  @ApiProperty({
    description: "Password for the new account (min 8 chars)",
    example: "Sup3rSecret!",
  })
  @IsString()
  @MinLength(8)
  password!: string;
}
