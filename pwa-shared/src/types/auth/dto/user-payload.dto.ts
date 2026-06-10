import { ResourceAccessLevel } from "../../org/roles/enums/resource-access-level.enum";
import { ScopeType } from "../../org/roles/enums/scope.enum";

export type UserPayload = {
    id: string;
    email: string | null;
    username: string;
    scope: ScopeType;
    contextId?: string;
    tgId?: string | null;
    hasPassword?: boolean;
    access: {
        pwaAccess: ResourceAccessLevel;
        pushesAccess: ResourceAccessLevel;
        domainsAccess: ResourceAccessLevel;
        usersAccess: ResourceAccessLevel;
        statisticsAccess: ResourceAccessLevel;
        tokensAccess: ResourceAccessLevel;
        billingAccess: ResourceAccessLevel;
    };
};
