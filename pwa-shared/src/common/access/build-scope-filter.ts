import { RpcException } from "@nestjs/microservices";
import { ResourceType } from "../../types/org/roles/enums/resource.enum";
import { ResourceAccessLevel } from "../../types/org/roles/enums/resource-access-level.enum";
import { ScopeType } from "../../types/org/roles/enums/scope.enum";
import { UserPayload } from "../../types/auth/dto/user-payload.dto";
import { RESOURCE_ACCESS_KEY } from "./resource-access-key";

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

  // CAMPAIGN scope implicitly has Organization-level access on every resource
  // (mirrors AccessInterceptor, which bypasses the level check for CAMPAIGN).
  // Scope to the whole campaign regardless of the granular access level in the
  // token — otherwise campaign users with an unset/None resource level would be
  // wrongly denied (e.g. analytics 500) or narrowed to just records they own.
  if (user.scope === ScopeType.CAMPAIGN) {
    return { [campaignField]: user.campaignId ?? user.contextId };
  }

  const level =
    user.access?.[RESOURCE_ACCESS_KEY[resource]] ?? ResourceAccessLevel.None;

  switch (level) {
    case ResourceAccessLevel.Organization:
      // contextId is the team id for TEAM scope, not the campaign id — use
      // the resolved campaignId (falls back to contextId for CAMPAIGN scope,
      // where they're the same value).
      return { [campaignField]: user.campaignId ?? user.contextId };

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
