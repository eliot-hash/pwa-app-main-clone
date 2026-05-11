import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export type PushScenarioScopeType = 'global' | 'geo' | 'pwa';
export type PushConditionType = 'install_no_reg' | 'reg_no_dep' | 'dep_exists';

export class CreateScenarioRuleDto {
  @ApiProperty({ enum: ['install_no_reg', 'reg_no_dep', 'dep_exists'] })
  conditionType!: PushConditionType;

  @ApiProperty({ example: 'Register now in {pwa_name}!' })
  titleTemplate!: string;

  @ApiProperty({ example: 'Complete your registration and get a bonus.' })
  bodyTemplate!: string;

  @ApiPropertyOptional({ example: 'en' })
  baseLanguage?: string;

  @ApiPropertyOptional({ default: true })
  isActive?: boolean;
}

export class UpdateScenarioRuleDto {
  @ApiPropertyOptional({ enum: ['install_no_reg', 'reg_no_dep', 'dep_exists'] })
  conditionType?: PushConditionType;

  @ApiPropertyOptional()
  titleTemplate?: string;

  @ApiPropertyOptional()
  bodyTemplate?: string;

  @ApiPropertyOptional()
  baseLanguage?: string;

  @ApiPropertyOptional()
  isActive?: boolean;
}

export class CreateScenarioSlotDto {
  @ApiProperty({ example: 1, description: '0=Sun, 1=Mon … 6=Sat' })
  dayOfWeek!: number;

  @ApiProperty({ example: '09:00', description: 'HH:MM local time' })
  timeLocal!: string;

  @ApiPropertyOptional({ default: true })
  isActive?: boolean;

  @ApiPropertyOptional({ type: () => [CreateScenarioRuleDto] })
  rules?: CreateScenarioRuleDto[];
}

export class UpdateScenarioSlotDto {
  @ApiPropertyOptional()
  dayOfWeek?: number;

  @ApiPropertyOptional()
  timeLocal?: string;

  @ApiPropertyOptional()
  isActive?: boolean;
}

export class CreateScenarioSetDto {
  @ApiProperty({ example: 'Global Default' })
  name!: string;

  @ApiProperty({ enum: ['global', 'geo', 'pwa'] })
  scopeType!: PushScenarioScopeType;

  @ApiPropertyOptional({ example: 'BR', description: 'GEO code or PWA app id depending on scopeType' })
  scopeValue?: string;

  @ApiPropertyOptional({ default: true })
  isActive?: boolean;
}

export class UpdateScenarioSetDto {
  @ApiPropertyOptional()
  name?: string;

  @ApiPropertyOptional({ enum: ['global', 'geo', 'pwa'] })
  scopeType?: PushScenarioScopeType;

  @ApiPropertyOptional()
  scopeValue?: string;

  @ApiPropertyOptional()
  isActive?: boolean;
}

export class UpsertScenarioDto extends UpdateScenarioSetDto {
  @ApiProperty({ type: () => [CreateScenarioSlotDto] })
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
