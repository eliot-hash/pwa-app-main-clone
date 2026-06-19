import { Prisma } from "@pwa/prisma";

// A user's statistics visibility is inherited from their PWA access: stats are
// shown only for the apps the user can access. SYSTEM sees everything ("all");
// everyone else is limited to a resolved set of accessible PWA ids.
export type PwaStatsScope =
  | { mode: "all" }
  | { mode: "apps"; appIds: string[] };

// Prisma adapter (eventLog.groupBy/count): restrict to the accessible apps.
export const statsScopeToWhere = (
  scope: PwaStatsScope,
): Prisma.EventLogWhereInput =>
  scope.mode === "all" ? {} : { pwaAppId: { in: scope.appIds } };

// Raw SQL adapter ($queryRaw). `prefix` qualifies the column for joined queries
// (e.g. "el."). Returns null when no restriction is needed (SYSTEM). An empty
// accessible set yields an always-false condition so no rows leak.
export const statsScopeToSql = (
  scope: PwaStatsScope,
  prefix = "",
): Prisma.Sql | null => {
  if (scope.mode === "all") return null;
  if (scope.appIds.length === 0) return Prisma.sql`1 = 0`;
  return Prisma.sql`${Prisma.raw(`${prefix}pwa_app_id`)} IN (${Prisma.join(scope.appIds)})`;
};
