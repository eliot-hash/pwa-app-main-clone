import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsString,
  IsEnum,
  IsOptional,
  IsBoolean,
  IsInt,
  Min,
  Max,
  IsIn,
  ValidateNested,
  IsArray,
  ArrayNotEmpty,
} from 'class-validator';
import { Type } from 'class-transformer';

export enum PushConditionType {
  INSTALL_NO_REG = 'install_no_reg',
  REG_NO_DEP = 'reg_no_dep',
  DEP_EXISTS = 'dep_exists',
}

/** Allowed delays (minutes) for event triggers — mirrors the panel DELAY_OPTIONS. */
export const PUSH_DELAY_OPTIONS = [5, 10, 30, 60, 120, 240] as const;
export type PushDelayMinutes = (typeof PUSH_DELAY_OPTIONS)[number];

// ── Localization ────────────────────────────────────────────────────────────────

export class PushTranslationDto {
  @ApiProperty({ example: 'en', description: 'BCP-47 primary subtag (en, es, pt …)' })
  @IsString()
  language!: string;

  @ApiProperty({ example: 'Register now in {pwa_name}!' })
  @IsString()
  titleTemplate!: string;

  @ApiProperty({ example: 'Complete your registration and get a bonus.' })
  @IsString()
  bodyTemplate!: string;

  @ApiPropertyOptional({
    default: false,
    description:
      'Fallback shown when the subscriber language is not in the list. Exactly one per push should be default.',
  })
  @IsBoolean()
  @IsOptional()
  isDefault?: boolean;
}

// ── Split-push variants (branches) ───────────────────────────────────────────────

export class PushVariantDto {
  @ApiProperty({
    example: 50,
    description:
      'Relative weight of this branch. A single variant is a plain push (weight 100); several variants make the rule/trigger a split push.',
  })
  @IsInt()
  @Min(1)
  @Max(100)
  weight!: number;

  @ApiProperty({ type: () => [PushTranslationDto] })
  @IsArray()
  @ArrayNotEmpty()
  @ValidateNested({ each: true })
  @Type(() => PushTranslationDto)
  translations!: PushTranslationDto[];
}

// ── Daily schedule (slots → rules) ───────────────────────────────────────────────

export class CreateScenarioRuleDto {
  @ApiProperty({ enum: PushConditionType })
  @IsEnum(PushConditionType)
  conditionType!: PushConditionType;

  @ApiProperty({ example: '09:00', description: 'HH:MM local time' })
  @IsString()
  timeLocal!: string;

  @ApiPropertyOptional({ default: true })
  @IsBoolean()
  @IsOptional()
  isActive?: boolean;

  @ApiProperty({
    type: () => [PushVariantDto],
    description: 'Always at least one branch; 2+ branches = split push.',
  })
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => PushVariantDto)
  @IsOptional()
  variants?: PushVariantDto[];

  @ApiPropertyOptional({
    type: () => [PushTranslationDto],
    deprecated: true,
    description: 'Legacy shape — treated as a single variant with weight 100.',
  })
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => PushTranslationDto)
  @IsOptional()
  translations?: PushTranslationDto[];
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

// ── Event schedule (triggers) ────────────────────────────────────────────────────

export class CreateScenarioTriggerDto {
  @ApiProperty({ enum: PushConditionType })
  @IsEnum(PushConditionType)
  conditionType!: PushConditionType;

  @ApiProperty({ enum: PUSH_DELAY_OPTIONS, example: 5, description: 'Minutes after the event' })
  @IsInt()
  @IsIn(PUSH_DELAY_OPTIONS as unknown as number[])
  delayMinutes!: number;

  @ApiPropertyOptional({ default: true })
  @IsBoolean()
  @IsOptional()
  isActive?: boolean;

  @ApiProperty({
    type: () => [PushVariantDto],
    description: 'Always at least one branch; 2+ branches = split push.',
  })
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => PushVariantDto)
  @IsOptional()
  variants?: PushVariantDto[];

  @ApiPropertyOptional({
    type: () => [PushTranslationDto],
    deprecated: true,
    description: 'Legacy shape — treated as a single variant with weight 100.',
  })
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => PushTranslationDto)
  @IsOptional()
  translations?: PushTranslationDto[];
}

// ── Scenario set ─────────────────────────────────────────────────────────────────

export class CreateScenarioSetDto {
  @ApiProperty({ example: 'Default' })
  @IsString()
  name!: string;

  @ApiProperty({ default: true })
  @IsBoolean()
  scheduleEnabled!: boolean;

  @ApiProperty({ default: false })
  @IsBoolean()
  eventEnabled!: boolean;

  @ApiPropertyOptional({ default: true })
  @IsBoolean()
  @IsOptional()
  isActive?: boolean;

  @ApiPropertyOptional({ type: () => [CreateScenarioSlotDto], description: 'Used when scheduleEnabled=true' })
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => CreateScenarioSlotDto)
  @IsOptional()
  slots?: CreateScenarioSlotDto[];

  @ApiPropertyOptional({ type: () => [CreateScenarioTriggerDto], description: 'Used when eventEnabled=true' })
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => CreateScenarioTriggerDto)
  @IsOptional()
  triggers?: CreateScenarioTriggerDto[];
}

export class UpdateScenarioSetDto {
  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  name?: string;

  @ApiPropertyOptional()
  @IsBoolean()
  @IsOptional()
  scheduleEnabled?: boolean;

  @ApiPropertyOptional()
  @IsBoolean()
  @IsOptional()
  eventEnabled?: boolean;

  @ApiPropertyOptional()
  @IsBoolean()
  @IsOptional()
  isActive?: boolean;
}

export class UpsertScenarioDto extends UpdateScenarioSetDto {
  @ApiPropertyOptional({ type: () => [CreateScenarioSlotDto] })
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => CreateScenarioSlotDto)
  @IsOptional()
  slots?: CreateScenarioSlotDto[];

  @ApiPropertyOptional({ type: () => [CreateScenarioTriggerDto] })
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => CreateScenarioTriggerDto)
  @IsOptional()
  triggers?: CreateScenarioTriggerDto[];
}

// ── Responses ────────────────────────────────────────────────────────────────────

export class PushTranslationResponse {
  @ApiProperty() id!: string;
  @ApiProperty() language!: string;
  @ApiProperty() titleTemplate!: string;
  @ApiProperty() bodyTemplate!: string;
  @ApiProperty() isDefault!: boolean;
}

export class ScenarioVariantResponse {
  @ApiProperty() id!: string;
  @ApiProperty() weight!: number;
  @ApiProperty({ type: () => [PushTranslationResponse] }) translations!: PushTranslationResponse[];
}

export class ScenarioRuleResponse {
  @ApiProperty() id!: string;
  @ApiProperty({ enum: PushConditionType }) conditionType!: PushConditionType;
  @ApiProperty() timeLocal!: string;
  @ApiProperty() isActive!: boolean;
  @ApiProperty({ type: () => [ScenarioVariantResponse] }) variants!: ScenarioVariantResponse[];
}

export class ScenarioSlotResponse {
  @ApiProperty() id!: string;
  @ApiProperty() dayOfWeek!: number;
  @ApiProperty() isActive!: boolean;
  @ApiProperty({ type: () => [ScenarioRuleResponse] }) rules!: ScenarioRuleResponse[];
}

export class ScenarioTriggerResponse {
  @ApiProperty() id!: string;
  @ApiProperty({ enum: PushConditionType }) conditionType!: PushConditionType;
  @ApiProperty() delayMinutes!: number;
  @ApiProperty() isActive!: boolean;
  @ApiProperty({ type: () => [ScenarioVariantResponse] }) variants!: ScenarioVariantResponse[];
}

export class ScenarioSetResponse {
  @ApiProperty() id!: string;
  @ApiProperty() name!: string;
  @ApiProperty() scheduleEnabled!: boolean;
  @ApiProperty() eventEnabled!: boolean;
  @ApiProperty() isActive!: boolean;
  @ApiProperty() createdAt!: string;
  @ApiProperty() updatedAt!: string;
  @ApiProperty({ type: () => [ScenarioSlotResponse] }) slots!: ScenarioSlotResponse[];
  @ApiProperty({ type: () => [ScenarioTriggerResponse] }) triggers!: ScenarioTriggerResponse[];
}
