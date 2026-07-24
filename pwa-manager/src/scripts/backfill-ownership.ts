import { PrismaClient } from "../../../pwa-prisma/src";

// for resources created before the access-control redesign. Without it, rows with
// NULL ownerId/teamId become invisible to Own/Team-scope users.
// Safe to re-run: every UPDATE is guarded by `... IS NULL`.

const prisma = new PrismaClient();

// PwaApp.ownerId — derived from the creating organization/team user.
const backfillPwaAppOwner = async () => {
  console.log(
    "[ownership-backfill] PwaApp.ownerId — from creator organization/team user...",
  );

  const fromOrganization = await prisma.$executeRawUnsafe(`
    UPDATE pwa_apps SET owner_id = (
      SELECT user_profile_id FROM organization_users WHERE id = created_by_campaign_user_id
    )
    WHERE owner_id IS NULL AND created_by_campaign_user_id IS NOT NULL
  `);

  const fromTeam = await prisma.$executeRawUnsafe(`
    UPDATE pwa_apps SET owner_id = (
      SELECT user_profile_id FROM team_users WHERE id = created_by_team_user_id
    )
    WHERE owner_id IS NULL AND created_by_team_user_id IS NOT NULL
  `);

  console.log(
    `[ownership-backfill] PwaApp.ownerId updated: ${fromOrganization} (organization creator) + ${fromTeam} (team creator)`,
  );
};

// Domain.ownerId / Domain.teamId — copied from the linked PwaApp.
// Domains without a pwa_app_id stay NULL → visible only at Organization level.
const backfillDomainOwnership = async () => {
  console.log(
    "[ownership-backfill] Domain.ownerId / Domain.teamId — from linked PwaApp...",
  );

  const owner = await prisma.$executeRawUnsafe(`
    UPDATE domains SET owner_id = pwa_apps.owner_id
    FROM pwa_apps
    WHERE domains.pwa_app_id = pwa_apps.id AND domains.owner_id IS NULL
  `);

  const team = await prisma.$executeRawUnsafe(`
    UPDATE domains SET team_id = pwa_apps.team_id
    FROM pwa_apps
    WHERE domains.pwa_app_id = pwa_apps.id AND domains.team_id IS NULL
  `);

  console.log(
    `[ownership-backfill] Domain updated: owner_id ${owner}, team_id ${team}`,
  );
};

// PixelToken — ownerId/teamId are always set at creation:
// no backfill is performed, but the report below verifies the invariant holds.

const countRaw = async (sql: string): Promise<bigint> => {
  const rows = await prisma.$queryRawUnsafe<{ count: bigint }[]>(sql);
  return rows[0]?.count ?? BigInt(0);
};

const report = async () => {
  const pwaNull = await countRaw(
    `SELECT COUNT(*)::bigint AS count FROM pwa_apps WHERE owner_id IS NULL`,
  );
  // Rows that genuinely cannot be backfilled (no creator recorded).
  const pwaNoCreator = await countRaw(
    `SELECT COUNT(*)::bigint AS count FROM pwa_apps
       WHERE owner_id IS NULL
         AND created_by_campaign_user_id IS NULL
         AND created_by_team_user_id IS NULL`,
  );
  const tokenNull = await countRaw(
    `SELECT COUNT(*)::bigint AS count FROM "pixel-token-manager" WHERE owner_id IS NULL`,
  );
  const domainNull = await countRaw(
    `SELECT COUNT(*)::bigint AS count FROM domains
       WHERE owner_id IS NULL AND pwa_app_id IS NOT NULL`,
  );

  console.log("[ownership-backfill] Report:");
  console.log(
    `  PwaApp without ownerId: ${pwaNull} (of which ${pwaNoCreator} have no creator → cannot backfill, visible only at Organization level)`,
  );
  console.log(
    `  PixelToken without ownerId: ${tokenNull} (expected 0 — set at creation)`,
  );
  console.log(`Domain (linked to a PwaApp) without ownerId: ${domainNull}`);

  // Anything still NULL despite having a creator is unexpected — surface it loudly.
  const unexpected = pwaNull - pwaNoCreator;
  if (unexpected > BigInt(0)) {
    console.warn(
      `[ownership-backfill] WARNING: ${unexpected} PwaApp row(s) still have NULL ownerId despite a recorded creator — investigate manually.`,
    );
  }
  if (tokenNull > BigInt(0)) {
    console.warn(
      `[ownership-backfill] WARNING: ${tokenNull} PixelToken row(s) have NULL ownerId — unexpected, they should be set at creation.`,
    );
  }
};

const main = async () => {
  console.log("[ownership-backfill] Starting (idempotent)...");
  await backfillPwaAppOwner();
  await backfillDomainOwnership();
  await report();
  console.log("[ownership-backfill] Done.");
};

main()
  .catch((err) => {
    console.error("[ownership-backfill] Failed:", err);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
