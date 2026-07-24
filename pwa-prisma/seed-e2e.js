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

const main = async () => {
  console.log('[seed-e2e] Starting teardown of previous run data...');

  // Collect the e2e role's access profile before cascade delete
  // (Role → RoleAccessProfile; roles are cascaded away by the organization delete).
  const oldRoles = await prisma.role.findMany({
    where: { orgId: E2E_CAMPAIGN },
    select: { accessProfileId: true },
  }).catch(() => []);
  const oldProfileIds = oldRoles.map(r => r.accessProfileId).filter(Boolean);

  // PwaApp has no onDelete:Cascade on organization — must delete before organization
  await prisma.pwaApp.deleteMany({ where: { orgId: E2E_CAMPAIGN } }).catch(() => {});
  await prisma.domain.deleteMany({ where: { id: E2E_DOMAIN_ID } }).catch(() => {});
  // orgUser cascades from organization, but delete explicitly first for clarity
  await prisma.organizationUser.deleteMany({ where: { userProfileId: E2E_USER_ID } }).catch(() => {});
  // organization cascades to roles
  await prisma.organization.deleteMany({ where: { id: E2E_CAMPAIGN } }).catch(() => {});
  await prisma.userProfile.deleteMany({ where: { id: E2E_USER_ID } }).catch(() => {});

  // Roles are gone (cascade); delete their now-orphaned access profiles
  if (oldProfileIds.length) {
    await prisma.roleAccessProfile.deleteMany({ where: { id: { in: oldProfileIds } } }).catch(() => {});
  }

  console.log('[seed-e2e] Teardown done. Seeding...');

  const passwordHash = await bcrypt.hash(E2E_PASSWORD, 10);

  // 1. RoleAccessProfile — full (Organization) access for the e2e owner role
  const accessProfile = await prisma.roleAccessProfile.create({
    data: {
      pwaAccess:     'Organization',
      pushesAccess:  'Organization',
      domainsAccess: 'Organization',
      usersAccess:   'Organization',
      tokensAccess:  'Organization',
      billingAccess: 'Organization',
    },
  });

  // 2. Organization (before Role because Role.orgId references it)
  await prisma.organization.create({
    data: { id: E2E_CAMPAIGN, name: 'E2E Organization' },
  });

  // 3. Role — owns its access profile (Role.accessProfileId → RoleAccessProfile)
  const role = await prisma.role.create({
    data: {
      name:            'E2E Organization Owner',
      scope:           'CAMPAIGN',
      priority:        20,
      orgId:      E2E_CAMPAIGN,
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

  // 7. OrganizationUser — links user to organization with the owner role
  await prisma.organizationUser.create({
    data: {
      userProfileId: E2E_USER_ID,
      orgId:    E2E_CAMPAIGN,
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
