import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsString, IsEnum, IsOptional, IsBoolean, IsInt, Min, Max, ValidateNested, IsArray } from 'class-validator';
import { Type } from 'class-transformer';

export enum PushScenarioScopeType {
  GLOBAL = 'global',
  GEO = 'geo',
  PWA = 'pwa',
}

export enum PushConditionType {
  INSTALL_NO_REG = 'install_no_reg',
  REG_NO_DEP = 'reg_no_dep',
  DEP_EXISTS = 'dep_exists',
}

export class CreateScenarioRuleDto {
  @ApiProperty({ enum: PushConditionType })
  @IsEnum(PushConditionType)
  conditionType!: PushConditionType;
  
  @ApiProperty({ example: '09:00', description: 'HH:MM local time' })
  @IsString()
  timeLocal!: string;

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
  @ApiPropertyOptional({ enum: PushConditionType })
  @IsEnum(PushConditionType)
  @IsOptional()
  conditionType?: PushConditionType;
  
  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  timeLocal?: string;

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
  @IsInt()
  @Min(0)
  @Max(6)
  dayOfWeek!: number;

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
  @IsInt()
  @Min(0)
  @Max(6)
  @IsOptional()
  dayOfWeek?: number;

  @ApiPropertyOptional()
  @IsBoolean()
  @IsOptional()
  isActive?: boolean;
}

export class CreateScenarioSetDto {
  @ApiProperty({ example: 'Global Default' })
  @IsString()
  name!: string;

  @ApiProperty({ enum: PushScenarioScopeType })
  @IsEnum(PushScenarioScopeType)
  scopeType!: PushScenarioScopeType;

  @ApiPropertyOptional({ example: 'BR', description: 'GEO code or PWA app id depending on scopeType' })
  @IsString()
  @IsOptional()
  scopeValue?: string;

  @ApiPropertyOptional({ default: true })
  @IsBoolean()
  @IsOptional()
  isActive?: boolean;

  @ApiPropertyOptional({ type: () => [CreateScenarioSlotDto] })
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => CreateScenarioSlotDto)
  @IsOptional()
  slots?: CreateScenarioSlotDto[];
}

export class UpdateScenarioSetDto {
  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  name?: string;

  @ApiPropertyOptional({ enum: PushScenarioScopeType })
  @IsEnum(PushScenarioScopeType)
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
  @ApiProperty({ enum: PushConditionType }) conditionType!: PushConditionType;
  @ApiProperty() timeLocal!: string;
  @ApiProperty() titleTemplate!: string;
  @ApiProperty() bodyTemplate!: string;
  @ApiProperty() baseLanguage!: string;
  @ApiProperty() isActive!: boolean;
}

export class ScenarioSlotResponse {
  @ApiProperty() id!: string;
  @ApiProperty() dayOfWeek!: number;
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
