import { RpcException } from "@nestjs/microservices";
import { status as GrpcStatus } from "@grpc/grpc-js";
import { Prisma } from "@pwa/prisma";
import { UserPayload, ScopeType, ResourceAccessLevel } from "@pwa/shared";

// Descriptor of the statistics scope a user is allowed to see. Built from the
// user's `statisticsAccess` level — independent of the concrete table, so it can
// be turned into a Prisma WHERE object (groupBy/count) or a raw SQL fragment
// ($queryRaw) by the adapters below.
export type StatsScope =
  | { mode: "all" } // SYSTEM — no filtering
  | { mode: "organization"; campaignId: string } // Organization level
  | { mode: "team"; teamId: string; ownerUserId: string } // Team level (OR own)
  | { mode: "own"; ownerUserId: string }; // Own level

// Statistics uses `ownerUserId` (not `ownerId`) on both EventLog and PwaSession.
export const buildStatsScope = (user: UserPayload): StatsScope => {
  // SYSTEM sees everything across all organizations — its contextId is not a
  // campaignId, so it must not be used as a filter.
  if (user.scope === ScopeType.SYSTEM) {
    return { mode: "all" };
  }

  const level = user.access?.statisticsAccess ?? ResourceAccessLevel.None;

  switch (level) {
    case ResourceAccessLevel.Organization:
      // CAMPAIGN-scope users implicitly get Organization; for both CAMPAIGN
      // scope and Organization level contextId is the campaignId.
      return { mode: "organization", campaignId: user.contextId ?? "" };

    case ResourceAccessLevel.Team:
      // teamId comes from contextId at TEAM scope. The OR own-records part
      // preserves access after a team transfer.
      return {
        mode: "team",
        teamId: user.contextId ?? "",
        ownerUserId: user.id,
      };

    case ResourceAccessLevel.Own:
      return { mode: "own", ownerUserId: user.id };

    case ResourceAccessLevel.None:
    default:
      // Statistics has no None level; a fail-safe role might still yield None —
      // deny without running any aggregation query.
      throw new RpcException({
        code: GrpcStatus.PERMISSION_DENIED,
        message: "Statistics access denied",
      });
  }
};

// Adapter for Prisma model queries (eventLog.groupBy/count).
export const statsScopeToWhere = (
  scope: StatsScope,
): Prisma.EventLogWhereInput => {
  switch (scope.mode) {
    case "all":
      return {};
    case "organization":
      return { campaignId: scope.campaignId };
    case "team":
      return {
        OR: [{ teamId: scope.teamId }, { ownerUserId: scope.ownerUserId }],
      };
    case "own":
      return { ownerUserId: scope.ownerUserId };
  }
};

// Adapter for raw SQL ($queryRaw). `prefix` is a hardcoded column qualifier such
// as "el." for joined queries (empty for plain ones). Returns null when no
// filtering is needed (SYSTEM), so the caller can skip adding a condition.
export const statsScopeToSql = (
  scope: StatsScope,
  prefix = "",
): Prisma.Sql | null => {
  const col = (name: string) => Prisma.raw(`${prefix}${name}`);
  switch (scope.mode) {
    case "all":
      return null;
    case "organization":
      return Prisma.sql`${col("campaign_id")} = ${scope.campaignId}`;
    case "team":
      return Prisma.sql`(${col("team_id")} = ${scope.teamId} OR ${col("owner_user_id")} = ${scope.ownerUserId})`;
    case "own":
      return Prisma.sql`${col("owner_user_id")} = ${scope.ownerUserId}`;
  }
};
