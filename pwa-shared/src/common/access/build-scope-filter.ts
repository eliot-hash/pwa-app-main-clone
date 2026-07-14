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
 * Serializable description of the subset of records a user may see for a
 * resource. Unlike the Prisma WHERE produced by `scopeWhere`, this is plain
 * scalars, so it can cross a gRPC boundary (e.g. gateway → push-service) and be
 * turned into a WHERE on the far side, where the requesting user is not known.
 *
 * `level: "System"` is the SYSTEM-scope sentinel meaning "no constraint".
 */
export interface ScopeContext {
  level: ResourceAccessLevel | "System";
  ownerId?: string;
  teamId?: string;
  campaignId?: string;
  /** Carried only so `scopeWhere` can name the resource in the None error. */
  resource?: ResourceType;
}

/**
 * Wire form of a ScopeContext as it crosses a gRPC boundary (e.g. the proto
 * `PushScope` message): `level` degrades to a plain string and `resource` is
 * dropped. The receiving service widens it back into a ScopeContext before
 * calling `scopeWhere`. `level: "System"` / empty means no restriction.
 */
export interface SerializedScope {
  level?: string;
  ownerId?: string;
  teamId?: string;
  campaignId?: string;
}

/**
 * Resolves, from a user's JWT, the scalar scope context for a resource — the
 * "which subset" decision, kept separate from building the Prisma WHERE so the
 * same decision can be serialized across services.
 *
 * - SYSTEM scope → `{ level: "System" }` (no constraint downstream).
 * - CAMPAIGN scope → Organization-level, scoped to the whole campaign,
 *   regardless of the granular access level in the token (see below).
 * - Otherwise (TEAM) the level is the user's access level for the resource;
 *   owner/team/campaign ids come from the JWT (campaignId falls back to
 *   contextId, where they are the same value).
 */
export const resolveScopeContext = (
  user: UserPayload,
  resource: ResourceType,
): ScopeContext => {
  if (user.scope === ScopeType.SYSTEM) {
    return { level: "System", resource };
  }

  // CAMPAIGN scope implicitly has Organization-level access on every resource
  // (mirrors AccessInterceptor, which bypasses the level check for CAMPAIGN).
  // Scope to the whole campaign regardless of the granular access level in the
  // token — otherwise campaign users with an unset/None resource level would be
  // wrongly denied (e.g. analytics 500) or narrowed to just records they own.
  if (user.scope === ScopeType.CAMPAIGN) {
    return {
      level: ResourceAccessLevel.Organization,
      campaignId: user.campaignId ?? user.contextId,
      resource,
    };
  }

  const level =
    user.access?.[RESOURCE_ACCESS_KEY[resource]] ?? ResourceAccessLevel.None;

  return {
    level,
    ownerId: user.id,
    teamId: user.contextId,
    campaignId: user.campaignId ?? user.contextId,
    resource,
  };
};

/**
 * Builds a Prisma WHERE fragment from a resolved scope context. Applied at the
 * database level, never as an in-memory post-filter.
 *
 * - `System` sees every record (no constraint).
 * - Organization level limits to the user's campaign.
 * - Team level limits to the user's team OR records the user owns (so a user
 *   moved between teams keeps access to resources they created elsewhere).
 * - Own level limits to records the user owns.
 * - None throws PERMISSION_DENIED before any query runs.
 */
export const scopeWhere = (
  ctx: ScopeContext,
  fields?: ScopeFilterFields,
): Record<string, unknown> => {
  const ownerField = fields?.ownerField ?? "ownerId";
  const teamField = fields?.teamField ?? "teamId";
  const campaignField = fields?.campaignField ?? "campaignId";

  switch (ctx.level) {
    case "System":
      return {};

    case ResourceAccessLevel.Organization:
      return { [campaignField]: ctx.campaignId };

    case ResourceAccessLevel.Team:
      return {
        OR: [{ [teamField]: ctx.teamId }, { [ownerField]: ctx.ownerId }],
      };

    case ResourceAccessLevel.Own:
      return { [ownerField]: ctx.ownerId };

    case ResourceAccessLevel.None:
    default:
      throw new RpcException({
        code: 7,
        message: `Access denied. No ${ctx.resource} access.`,
      });
  }
};

/**
 * Builds a Prisma WHERE fragment that restricts a list query to the records a
 * user is allowed to see, based on the access level the JWT carries for the
 * requested resource. Thin composition of `resolveScopeContext` (which subset)
 * and `scopeWhere` (how to express it) — see those for the per-level rules.
 */
export const buildScopeFilter = (
  user: UserPayload,
  resource: ResourceType,
  fields?: ScopeFilterFields,
): Record<string, unknown> =>
  scopeWhere(resolveScopeContext(user, resource), fields);
