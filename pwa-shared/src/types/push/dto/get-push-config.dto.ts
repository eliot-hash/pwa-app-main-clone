import { IsString } from 'class-validator'

export class GetPushConfigDto {
  @IsString()
  pwaAppId!: string
}

export class PushConfigResponseDto {
  vapidPublicKey!: string
}
