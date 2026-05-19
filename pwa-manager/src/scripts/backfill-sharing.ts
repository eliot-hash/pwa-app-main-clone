import { PrismaClient, WorkingObjectType } from "../../../pwa-prisma/src";

const prisma = new PrismaClient();

const createFullAccessShare = async (
  tx: Omit<PrismaClient, "$connect" | "$disconnect" | "$on" | "$transaction" | "$use" | "$extends">,
  workingObjectId: string,
  userProfileId: string,
): Promise<void> => {
  const crud = await tx.crudAccessRules.create({
    data: { read: true, update: true, delete: true, create: true },
  });
  const profile = await tx.accessProfile.create({
    data: { name: `auto-${crud.id}`, crudRulesId: crud.id },
  });
  await tx.shareUserProfile.create({
    data: {
      workingObjectId,
      userProfileId,
      accessProfileId: profile.id,
      createdBy: userProfileId,
    },
  });
};

const backfillPwaShares = async (): Promise<void> => {
  console.log("[backfill] Starting PWA shares backfill...");

  let created = 0;
  let skipped = 0;

  const pwaLinks = await prisma.workingObjectPwa.findMany({
    include: {
      pwaApp: { select: { id: true, ownerId: true } },
    },
  });

  for (const link of pwaLinks) {
    const { workingObjectId, pwaApp } = link;
    const ownerId = pwaApp?.ownerId;
    if (!ownerId) { skipped++; continue; }

    const existing = await prisma.shareUserProfile.findFirst({
      where: { workingObjectId, userProfileId: ownerId },
    });

    if (existing) { skipped++; continue; }

    await prisma.$transaction((tx) =>
      createFullAccessShare(tx, workingObjectId, ownerId),
    );
    created++;
  }

  const pwasWithoutWo = await prisma.pwaApp.findMany({
    where: { workingObjectLink: null },
    select: { id: true, ownerId: true },
  });

  for (const pwa of pwasWithoutWo) {
    const ownerId = pwa.ownerId;
    if (!ownerId) { skipped++; continue; }

    await prisma.$transaction(async (tx) => {
      const wo = await tx.workingObject.create({
        data: { type: WorkingObjectType.PWA },
      });
      await tx.workingObjectPwa.create({
        data: { workingObjectId: wo.id, pwaAppId: pwa.id },
      });
      await createFullAccessShare(tx, wo.id, ownerId);
    });
    created++;
  }

  console.log(`[backfill] PWA done: ${created} created, ${skipped} skipped`);
};


const backfillTeamShares = async (): Promise<void> => {
  console.log("[backfill] Starting Team shares backfill...");

  const teamsWithoutWo = await prisma.team.findMany({
    where: { workingObjectLink: null },
    select: { id: true, teamLead: { select: { userProfileId: true } } },
  });

  let created = 0;
  let skipped = 0;

  for (const team of teamsWithoutWo) {
    const ownerId = team.teamLead?.userProfileId;
    if (!ownerId) { skipped++; continue; }

    await prisma.$transaction(async (tx) => {
      const wo = await tx.workingObject.create({
        data: { type: WorkingObjectType.TEAM },
      });
      await tx.workingObjectTeam.create({
        data: { workingObjectId: wo.id, teamId: team.id },
      });
      await createFullAccessShare(tx, wo.id, ownerId);
    });
    created++;
  }

  const teamsWithWo = await prisma.workingObjectTeam.findMany({
    include: { team: { select: { teamLead: { select: { userProfileId: true } } } } },
  });

  for (const link of teamsWithWo) {
    const { workingObjectId } = link;
    const ownerId = link.team?.teamLead?.userProfileId;
    if (!ownerId) { skipped++; continue; }

    const existing = await prisma.shareUserProfile.findFirst({
      where: { workingObjectId, userProfileId: ownerId },
    });
    if (existing) { skipped++; continue; }

    await prisma.$transaction((tx) =>
      createFullAccessShare(tx, workingObjectId, ownerId),
    );
    created++;
  }

  console.log(`[backfill] Team done: ${created} created, ${skipped} skipped`);
};

const run = async (): Promise<void> => {
  console.log("[backfill] Connecting to database...");
  await prisma.$connect();

  try {
    await backfillPwaShares();
    await backfillTeamShares();
    console.log("[backfill] Completed successfully");
  } finally {
    await prisma.$disconnect();
  }
};

run()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error("[backfill] Fatal error:", err);
    process.exit(1);
  });
