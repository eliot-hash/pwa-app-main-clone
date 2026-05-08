import { IsString, IsOptional } from 'class-validator'

export class TestBroadcastDto {
  @IsString()
  pwaAppId!: string

  @IsString()
  title!: string

  @IsString()
  body!: string

  @IsOptional()
  @IsString()
  deeplink?: string
}
