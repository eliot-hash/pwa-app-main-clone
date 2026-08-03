'use strict';

/**
 * Seeds the read-only bonus-preset catalog ("Create from catalog" in the panel).
 *
 * DB-only and portable: no HTTP/gRPC call happens here, so it produces the same
 * rows in any environment. Artwork is NOT part of this script — asset URLs are
 * environment-specific (dev/staging/prod use different buckets), so they are
 * filled in afterwards, per environment, by
 * pwa-manager/src/scripts/provision-bonus-catalog-assets.ts (it lives there
 * because uploading needs a gRPC client, which pwa-manager already ships).
 *
 * Every step is an upsert — re-running adds nothing.
 *
 *   node seed-bonus-templates.js
 */

const { PrismaClient } = require('@prisma/client');
const { DEFAULT_GAME_TYPE, CATALOG } = require('./bonus-catalog.data');

const prisma = new PrismaClient();

// Catalog rows need an owning organization (BonusPreset.orgId is NOT nullable),
// but must not belong to any real customer organization. This reserved one exists
// only to satisfy that FK and is filtered out of organization listings — keep the
// name in sync with BONUS_TEMPLATE_ORGANIZATION_NAME
// (pwa-shared/src/constants/bonus-catalog.ts); this file is plain CommonJS and
// cannot import it.
const TEMPLATE_ORGANIZATION_ID = 'b0000000-0000-0000-0000-00000000c001';
const TEMPLATE_ORGANIZATION_NAME = '__bonus_template_library__';

const TEMPLATE_ROLE_NAME = 'Bonus Template Library Service';

// Service actor only — no passwordHash, so it can never sign in.
const TEMPLATE_USER_ID = 'b0000000-0000-0000-0000-0000000000a1';
const TEMPLATE_USERNAME = '__bonus_template_library_service__';

const upsertTemplateOrganization = async () => {
  const organization = await prisma.organization.upsert({
    where: { name: TEMPLATE_ORGANIZATION_NAME },
    create: { id: TEMPLATE_ORGANIZATION_ID, name: TEMPLATE_ORGANIZATION_NAME },
    update: {},
  });
  return organization.id;
};

// Role.id is an autoincrement Int and its name-uniqueness lives in partial DB
// indexes Prisma cannot express, so this is a find-then-create rather than upsert.
const upsertTemplateRole = async (orgId) => {
  const existing = await prisma.role.findFirst({
    where: { name: TEMPLATE_ROLE_NAME, orgId },
  });
  if (existing) return existing.id;

  const accessProfile = await prisma.roleAccessProfile.create({
    data: {
      pwaAccess: 'Own',
      pushesAccess: 'None',
      domainsAccess: 'Own',
      usersAccess: 'None',
      tokensAccess: 'None',
      billingAccess: 'None',
    },
  });

  const role = await prisma.role.create({
    data: {
      name: TEMPLATE_ROLE_NAME,
      scope: 'CAMPAIGN',
      priority: 20,
      orgId,
      accessProfileId: accessProfile.id,
    },
  });
  return role.id;
};

// The actual access lever is UserProfile.scope = CAMPAIGN — a CAMPAIGN-scope actor
// is treated as Organization on every resource regardless of its role profile.
const upsertTemplateActor = async (orgId, roleId) => {
  const user = await prisma.userProfile.upsert({
    where: { username: TEMPLATE_USERNAME },
    create: {
      id: TEMPLATE_USER_ID,
      username: TEMPLATE_USERNAME,
      scope: 'CAMPAIGN',
      status: 'active',
    },
    update: {},
  });

  await prisma.organizationUser.upsert({
    where: { userProfileId: user.id },
    create: { userProfileId: user.id, orgId, roleId },
    update: {},
  });

  return user.id;
};

// BonusPreset has no unique constraint on (orgId, name) — find-then-write,
// same idempotency guarantee.
const upsertCatalogPreset = async (entry, orgId, ownerId) => {
  const mainLocale = (entry.contents.find((c) => c.isDefault) || entry.contents[0]).locale;
  const knownNames = [entry.name, ...(entry.legacyNames || [])];
  const existing = await prisma.bonusPreset.findFirst({
    where: { orgId, name: { in: knownNames } },
  });

  const data = {
    name: entry.name,
    gameType: entry.gameType || DEFAULT_GAME_TYPE,
    orgId,
    ownerId,
    isTemplate: true,
    isDeleted: false,
    config: entry.config,
    mainLocale,
    // Left empty on purpose — artwork is uploaded per environment by
    // provision-bonus-catalog-assets.js, never by this portable seed.
    assetSlots: {},
  };

  const preset = existing
    ? await prisma.bonusPreset.update({
        where: { id: existing.id },
        // assetSlots is omitted so a re-run never wipes URLs the provisioning
        // script already wrote.
        data: { ...data, assetSlots: undefined },
      })
    : await prisma.bonusPreset.create({ data });

  for (const content of entry.contents) {
    await prisma.bonusPresetContent.upsert({
      where: { bonusPresetId_locale: { bonusPresetId: preset.id, locale: content.locale } },
      create: {
        bonusPresetId: preset.id,
        locale: content.locale,
        isDefault: content.isDefault,
        bonus: content.bonus,
      },
      update: { isDefault: content.isDefault, bonus: content.bonus },
    });
  }

  return { id: preset.id, created: !existing };
};

const main = async () => {
  console.log('[seed-bonus-templates] Seeding bonus preset catalog...');

  const orgId = await upsertTemplateOrganization();
  const roleId = await upsertTemplateRole(orgId);
  const ownerId = await upsertTemplateActor(orgId, roleId);

  let created = 0;
  for (const entry of CATALOG) {
    const result = await upsertCatalogPreset(entry, orgId, ownerId);
    created += result.created ? 1 : 0;
    console.log(`  ${result.created ? 'created' : 'updated'}: ${entry.name} (${result.id})`);
  }

  const total = await prisma.bonusPreset.count({ where: { isTemplate: true, isDeleted: false } });
  console.log(`[seed-bonus-templates] Done. ${created} new, ${total} catalog presets total.`);
  console.log('[seed-bonus-templates] Next (per environment): pwa-manager/src/scripts/provision-bonus-catalog-assets.ts');
};

main()
  .catch((e) => { console.error('[seed-bonus-templates] Error:', e); process.exit(1); })
  .finally(() => prisma.$disconnect());
