import { IsString, IsOptional, IsArray, IsInt, IsIn, ValidateNested, Min } from 'class-validator'
import { Type } from 'class-transformer'

export class PushSegmentDto {
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  geos?: string[]

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  languages?: string[]

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  devices?: string[]

  @IsOptional()
  @IsInt()
  @Min(1)
  lastSeenDays?: number

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  customIds?: string[]
}

export class PushContentDto {
  @IsString()
  locale!: string

  @IsString()
  title!: string

  @IsString()
  body!: string

  @IsOptional()
  @IsString()
  deeplink?: string
}

export class PushTriggerDto {
  @IsString()
  eventName!: string

  @IsOptional()
  @IsInt()
  @Min(0)
  delayMinutes?: number
}

export class CreatePushCampaignDto {
  @IsString()
  pwaAppId!: string

  @IsString()
  name!: string

  @IsIn(['one_shot', 'trigger'])
  type!: 'one_shot' | 'trigger'

  @IsOptional()
  @IsInt()
  @Min(1)
  dailyFrequencyLimit?: number

  @IsOptional()
  @IsString()
  scheduleTime?: string

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => PushSegmentDto)
  segments?: PushSegmentDto[]

  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => PushContentDto)
  contents!: PushContentDto[]

  @IsOptional()
  @ValidateNested()
  @Type(() => PushTriggerDto)
  trigger?: PushTriggerDto
}
