import { RpcException } from "@nestjs/microservices";
import { ResourceType } from "../../types/org/roles/enums/resource.enum";
import {
  ResourceAccessLevel,
} from "../../types/org/roles/enums/resource-access-level.enum";
import { ScopeType } from "../../types/org/roles/enums/scope.enum";
import { UserPayload } from "../../types/auth/dto/user-payload.dto";

type AccessKey = keyof UserPayload["access"];

const RESOURCE_ACCESS_KEY: Record<ResourceType, AccessKey> = {
  [ResourceType.PWA]: "pwaAccess",
  [ResourceType.PUSHES]: "pushesAccess",
  [ResourceType.DOMAINS]: "domainsAccess",
  [ResourceType.USERS]: "usersAccess",
  [ResourceType.STATISTICS]: "statisticsAccess",
  [ResourceType.TOKENS]: "tokensAccess",
  [ResourceType.BILLING]: "billingAccess",
};

/**
 * Field names of the queried model used to scope records to a user.
 * Override `ownerField` for models that store ownership under a different
 * column (e.g. PwaSession uses `ownerUserId` instead of `ownerId`).
 */
export interface ScopeFilterFields {
  ownerField?: string;
  teamField?: string;
  campaignField?: string;
}

/**
 * Builds a Prisma WHERE fragment that restricts a list query to the records a
 * user is allowed to see, based on the access level the JWT carries for the
 * requested resource. Applied at the database level, never as an in-memory
 * post-filter.
 *
 * - SYSTEM scope sees every record (no constraint).
 * - Organization level limits to the user's campaign.
 * - Team level limits to the user's team OR records the user owns (so a user
 *   moved between teams keeps access to resources they created elsewhere).
 * - Own level limits to records the user owns.
 * - None throws PERMISSION_DENIED before any query runs.
 */
export const buildScopeFilter = (
  user: UserPayload,
  resource: ResourceType,
  fields?: ScopeFilterFields,
): Record<string, unknown> => {
  if (user.scope === ScopeType.SYSTEM) {
    return {};
  }

  const ownerField = fields?.ownerField ?? "ownerId";
  const teamField = fields?.teamField ?? "teamId";
  const campaignField = fields?.campaignField ?? "campaignId";

  const level =
    user.access?.[RESOURCE_ACCESS_KEY[resource]] ?? ResourceAccessLevel.None;

  switch (level) {
    case ResourceAccessLevel.Organization:
      return { [campaignField]: user.contextId };

    case ResourceAccessLevel.Team:
      return {
        OR: [{ [teamField]: user.contextId }, { [ownerField]: user.id }],
      };

    case ResourceAccessLevel.Own:
      return { [ownerField]: user.id };

    case ResourceAccessLevel.None:
    default:
      throw new RpcException({
        code: 7,
        message: `Access denied. No ${resource} access.`,
      });
  }
};
