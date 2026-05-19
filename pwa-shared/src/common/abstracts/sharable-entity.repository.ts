import { ScopeType } from "../../types/org/roles/enums/scope.enum";

export type CrudRules = {
  read: boolean;
  update: boolean;
  delete: boolean;
  create: boolean;
};

export const SHARABLE_REPO_TOKEN = "SHARABLE_REPO_TOKEN";

export abstract class SharableEntityRepository {
  abstract getCrudRulesMap(
    userId: string,
    scope: ScopeType,
    contextId: string | undefined,
    workingObjectIds: string[],
  ): Promise<Map<string, CrudRules>>;
}
