import { IsString, IsOptional } from 'class-validator'

export class TestBroadcastDto {
  @IsString()
  title!: string

  @IsString()
  body!: string

  @IsOptional()
  @IsString()
  deeplink?: string
}
