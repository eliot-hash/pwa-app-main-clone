import { ResourceAccessLevel } from "../../org/roles/enums/resource-access-level.enum";
import { ScopeType } from "../../org/roles/enums/scope.enum";

export type UserPayload = {
  id: string;
  email: string | null;
  username: string;
  scope: ScopeType;
  contextId?: string;
  // The user's actual campaign id, regardless of scope. For CAMPAIGN scope
  // this equals contextId; for TEAM scope, contextId is the team id, so this
  // is resolved separately via the team's campaignId (see mapUserToPayload).
  campaignId?: string;
  tgId?: string | null;
  googleId?: string | null;
  hasPassword?: boolean;
  access: {
    pwaAccess: ResourceAccessLevel;
    pushesAccess: ResourceAccessLevel;
    domainsAccess: ResourceAccessLevel;
    usersAccess: ResourceAccessLevel;
    tokensAccess: ResourceAccessLevel;
    billingAccess: ResourceAccessLevel;
    templatesAccess: ResourceAccessLevel;
  };
};
