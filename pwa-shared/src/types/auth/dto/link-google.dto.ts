import { IsNotEmpty, IsString } from "class-validator";
import { ApiProperty } from "@nestjs/swagger";

export class LinkGoogleDto {
  @ApiProperty({
    description:
      "Google credential (id_token) from Google Identity Services to link to the authenticated account",
  })
  @IsNotEmpty()
  @IsString()
  idToken!: string;
}
