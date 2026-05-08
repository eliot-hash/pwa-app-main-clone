import { IsString, IsOptional } from 'class-validator'

export class RegisterSubscriberDto {
  @IsString()
  pwaAppId!: string

  @IsString()
  endpoint!: string

  @IsString()
  p256dh!: string

  @IsString()
  authKey!: string

  @IsOptional()
  @IsString()
  lang?: string

  @IsOptional()
  @IsString()
  timezone?: string
}
