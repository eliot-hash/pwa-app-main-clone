export type PushScenarioScopeType = 'global' | 'geo' | 'pwa';
export type PushConditionType = 'install_no_reg' | 'reg_no_dep' | 'dep_exists';

export class CreateScenarioRuleDto {
  conditionType!: PushConditionType;
  titleTemplate!: string;
  bodyTemplate!: string;
  baseLanguage?: string;
  isActive?: boolean;
}

export class UpdateScenarioRuleDto {
  conditionType?: PushConditionType;
  titleTemplate?: string;
  bodyTemplate?: string;
  baseLanguage?: string;
  isActive?: boolean;
}

export class CreateScenarioSlotDto {
  dayOfWeek!: number;
  timeLocal!: string;
  isActive?: boolean;
  rules?: CreateScenarioRuleDto[];
}

export class UpdateScenarioSlotDto {
  dayOfWeek?: number;
  timeLocal?: string;
  isActive?: boolean;
}

export class CreateScenarioSetDto {
  name!: string;
  scopeType!: PushScenarioScopeType;
  scopeValue?: string;
  isActive?: boolean;
}

export class UpdateScenarioSetDto {
  name?: string;
  scopeType?: PushScenarioScopeType;
  scopeValue?: string;
  isActive?: boolean;
}

export class ScenarioRuleResponse {
  id!: string;
  conditionType!: PushConditionType;
  titleTemplate!: string;
  bodyTemplate!: string;
  baseLanguage!: string;
  isActive!: boolean;
}

export class ScenarioSlotResponse {
  id!: string;
  dayOfWeek!: number;
  timeLocal!: string;
  isActive!: boolean;
  rules!: ScenarioRuleResponse[];
}

export class ScenarioSetResponse {
  id!: string;
  name!: string;
  scopeType!: PushScenarioScopeType;
  scopeValue?: string;
  priority!: number;
  isActive!: boolean;
  createdAt!: string;
  updatedAt!: string;
  slots!: ScenarioSlotResponse[];
}
