import { IsNotEmpty, IsString } from "class-validator";
import { ApiProperty } from "@nestjs/swagger";

export class GoogleAuthDto {
  @ApiProperty({
    description: "Google credential (id_token) from Google Identity Services",
  })
  @IsNotEmpty()
  @IsString()
  idToken!: string;
}
