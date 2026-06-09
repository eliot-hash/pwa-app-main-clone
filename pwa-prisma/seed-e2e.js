'use strict';

const bcrypt = require('bcryptjs');
const { PrismaClient } = require('@prisma/client');

const prisma = new PrismaClient();

const E2E_USER_ID            = 'e2e00000-0000-0000-0000-000000000001';
const E2E_CAMPAIGN           = 'e2e00000-0000-0000-0000-000000000002';
const E2E_DOMAIN_ID          = 'e2e00000-0000-0000-0000-000000000003';
const E2E_EMAIL              = 'e2e@bigd.local';
const E2E_PASSWORD           = 'E2eTest1234!';
const E2E_USERNAME           = 'e2e-tester';
const E2E_HOSTNAME           = 'e2e.bigd.local';
const E2E_ACCESS_PROFILE_NAME = 'e2e-access-profile';

const main = async () => {
  console.log('[seed-e2e] Starting teardown of previous run data...');

  // PwaApp has no onDelete:Cascade on campaign — must delete before campaign
  await prisma.pwaApp.deleteMany({ where: { campaignId: E2E_CAMPAIGN } }).catch(() => {});
  await prisma.domain.deleteMany({ where: { id: E2E_DOMAIN_ID } }).catch(() => {});
  // campaignUser cascades from campaign, but delete explicitly first for clarity
  await prisma.campaignUser.deleteMany({ where: { userProfileId: E2E_USER_ID } }).catch(() => {});
  // campaign cascades to roles and roleAccess
  await prisma.campaign.deleteMany({ where: { id: E2E_CAMPAIGN } }).catch(() => {});
  await prisma.userProfile.deleteMany({ where: { id: E2E_USER_ID } }).catch(() => {});

  // Clean up AccessProfile and linked GlobalAccessRules from previous runs
  const oldProfiles = await prisma.accessProfile.findMany({
    where: { name: E2E_ACCESS_PROFILE_NAME },
    select: { id: true, globalRulesId: true },
  }).catch(() => []);
  const oldRuleIds = oldProfiles.map(p => p.globalRulesId).filter(Boolean);
  await prisma.accessProfile.deleteMany({ where: { name: E2E_ACCESS_PROFILE_NAME } }).catch(() => {});
  if (oldRuleIds.length) {
    await prisma.globalAccessRules.deleteMany({ where: { id: { in: oldRuleIds } } }).catch(() => {});
  }

  console.log('[seed-e2e] Teardown done. Seeding...');

  const passwordHash = await bcrypt.hash(E2E_PASSWORD, 10);

  // 1. GlobalAccessRules — full access for e2e user
  const globalRules = await prisma.globalAccessRules.create({
    data: {
      statAccess:    'Manage',
      finAccess:     'Manage',
      logAccess:     'Manage',
      usersAccess:   'Manage',
      sharingAccess: 'Manage',
    },
  });

  // 2. AccessProfile
  const accessProfile = await prisma.accessProfile.create({
    data: {
      name:          E2E_ACCESS_PROFILE_NAME,
      globalRulesId: globalRules.id,
    },
  });

  // 3. Campaign (before Role because Role.campaignId references it)
  await prisma.campaign.create({
    data: { id: E2E_CAMPAIGN, name: 'E2E Campaign' },
  });

  // 4. Role
  const role = await prisma.role.create({
    data: {
      name:       'E2E Campaign Owner',
      scope:      'CAMPAIGN',
      priority:   20,
      campaignId: E2E_CAMPAIGN,
    },
  });

  // 5. RoleAccess — links Role to AccessProfile
  await prisma.roleAccess.create({
    data: {
      roleId:          role.id,
      accessProfileId: accessProfile.id,
    },
  });

  // 6. UserProfile
  await prisma.userProfile.create({
    data: {
      id:           E2E_USER_ID,
      username:     E2E_USERNAME,
      email:        E2E_EMAIL,
      passwordHash: passwordHash,
      scope:        'CAMPAIGN',
      status:       'active',
    },
  });

  // 7. CampaignUser — links user to campaign with the owner role
  await prisma.campaignUser.create({
    data: {
      userProfileId: E2E_USER_ID,
      campaignId:    E2E_CAMPAIGN,
      roleId:        role.id,
    },
  });

  // 8. Domain — active, not yet linked to any PWA
  await prisma.domain.create({
    data: {
      id:       E2E_DOMAIN_ID,
      hostname: E2E_HOSTNAME,
      status:   'active',
      ownerId:  E2E_USER_ID,
    },
  });

  console.log('[seed-e2e] Done.');
  console.log(`  user:   ${E2E_EMAIL} / ${E2E_PASSWORD}`);
  console.log(`  domain: ${E2E_HOSTNAME}`);
};

main()
  .catch((e) => { console.error('[seed-e2e] Error:', e); process.exit(1); })
  .finally(() => prisma.$disconnect());
