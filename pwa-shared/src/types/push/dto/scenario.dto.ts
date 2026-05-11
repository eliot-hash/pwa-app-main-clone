import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsString, IsEnum, IsOptional, IsBoolean, IsNumber, ValidateNested, IsArray } from 'class-validator';
import { Type } from 'class-transformer';

export type PushScenarioScopeType = 'global' | 'geo' | 'pwa';
export type PushConditionType = 'install_no_reg' | 'reg_no_dep' | 'dep_exists';

export class CreateScenarioRuleDto {
  @ApiProperty({ enum: ['install_no_reg', 'reg_no_dep', 'dep_exists'] })
  @IsEnum(['install_no_reg', 'reg_no_dep', 'dep_exists'])
  conditionType!: PushConditionType;

  @ApiProperty({ example: 'Register now in {pwa_name}!' })
  @IsString()
  titleTemplate!: string;

  @ApiProperty({ example: 'Complete your registration and get a bonus.' })
  @IsString()
  bodyTemplate!: string;

  @ApiPropertyOptional({ example: 'en' })
  @IsString()
  @IsOptional()
  baseLanguage?: string;

  @ApiPropertyOptional({ default: true })
  @IsBoolean()
  @IsOptional()
  isActive?: boolean;
}

export class UpdateScenarioRuleDto {
  @ApiPropertyOptional({ enum: ['install_no_reg', 'reg_no_dep', 'dep_exists'] })
  @IsEnum(['install_no_reg', 'reg_no_dep', 'dep_exists'])
  @IsOptional()
  conditionType?: PushConditionType;

  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  titleTemplate?: string;

  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  bodyTemplate?: string;

  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  baseLanguage?: string;

  @ApiPropertyOptional()
  @IsBoolean()
  @IsOptional()
  isActive?: boolean;
}

export class CreateScenarioSlotDto {
  @ApiProperty({ example: 1, description: '0=Sun, 1=Mon … 6=Sat' })
  @IsNumber()
  dayOfWeek!: number;

  @ApiProperty({ example: '09:00', description: 'HH:MM local time' })
  @IsString()
  timeLocal!: string;

  @ApiPropertyOptional({ default: true })
  @IsBoolean()
  @IsOptional()
  isActive?: boolean;

  @ApiPropertyOptional({ type: () => [CreateScenarioRuleDto] })
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => CreateScenarioRuleDto)
  @IsOptional()
  rules?: CreateScenarioRuleDto[];
}

export class UpdateScenarioSlotDto {
  @ApiPropertyOptional()
  @IsNumber()
  @IsOptional()
  dayOfWeek?: number;

  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  timeLocal?: string;

  @ApiPropertyOptional()
  @IsBoolean()
  @IsOptional()
  isActive?: boolean;
}

export class CreateScenarioSetDto {
  @ApiProperty({ example: 'Global Default' })
  @IsString()
  name!: string;

  @ApiProperty({ enum: ['global', 'geo', 'pwa'] })
  @IsEnum(['global', 'geo', 'pwa'])
  scopeType!: PushScenarioScopeType;

  @ApiPropertyOptional({ example: 'BR', description: 'GEO code or PWA app id depending on scopeType' })
  @IsString()
  @IsOptional()
  scopeValue?: string;

  @ApiPropertyOptional({ default: true })
  @IsBoolean()
  @IsOptional()
  isActive?: boolean;
}

export class UpdateScenarioSetDto {
  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  name?: string;

  @ApiPropertyOptional({ enum: ['global', 'geo', 'pwa'] })
  @IsEnum(['global', 'geo', 'pwa'])
  @IsOptional()
  scopeType?: PushScenarioScopeType;

  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  scopeValue?: string;

  @ApiPropertyOptional()
  @IsBoolean()
  @IsOptional()
  isActive?: boolean;
}

export class UpsertScenarioDto extends UpdateScenarioSetDto {
  @ApiProperty({ type: () => [CreateScenarioSlotDto] })
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => CreateScenarioSlotDto)
  slots!: CreateScenarioSlotDto[];
}

export class ScenarioRuleResponse {
  @ApiProperty() id!: string;
  @ApiProperty({ enum: ['install_no_reg', 'reg_no_dep', 'dep_exists'] }) conditionType!: PushConditionType;
  @ApiProperty() titleTemplate!: string;
  @ApiProperty() bodyTemplate!: string;
  @ApiProperty() baseLanguage!: string;
  @ApiProperty() isActive!: boolean;
}

export class ScenarioSlotResponse {
  @ApiProperty() id!: string;
  @ApiProperty() dayOfWeek!: number;
  @ApiProperty() timeLocal!: string;
  @ApiProperty() isActive!: boolean;
  @ApiProperty({ type: () => [ScenarioRuleResponse] }) rules!: ScenarioRuleResponse[];
}

export class ScenarioSetResponse {
  @ApiProperty() id!: string;
  @ApiProperty() name!: string;
  @ApiProperty({ enum: ['global', 'geo', 'pwa'] }) scopeType!: PushScenarioScopeType;
  @ApiPropertyOptional() scopeValue?: string;
  @ApiProperty() priority!: number;
  @ApiProperty() isActive!: boolean;
  @ApiProperty() createdAt!: string;
  @ApiProperty() updatedAt!: string;
  @ApiProperty({ type: () => [ScenarioSlotResponse] }) slots!: ScenarioSlotResponse[];
}
