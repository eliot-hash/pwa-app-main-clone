import { IsInt, IsNotEmpty, IsString } from "class-validator";
import { Type } from "class-transformer";
import { ApiProperty } from "@nestjs/swagger";

export class UpdateMemberRoleDto {
  @ApiProperty({
    description: "ID of the member (user profile) whose role is changing",
    example: "a0eebc99-9c0b-4ef8-bb6d-6bb9bd380a11",
  })
  @IsString()
  @IsNotEmpty()
  userId!: string;

  @ApiProperty({
    description: "ID of the new role to assign",
    example: 42,
  })
  @Type(() => Number)
  @IsInt()
  roleId!: number;
}
