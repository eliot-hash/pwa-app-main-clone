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

const prisma = new PrismaClient();

// Catalog rows need an owning campaign (BonusPreset.campaignId is NOT nullable),
// but must not belong to any real customer campaign. This reserved one exists
// only to satisfy that FK and is filtered out of campaign listings — keep the
// name in sync with BONUS_TEMPLATE_CAMPAIGN_NAME
// (pwa-shared/src/constants/bonus-catalog.ts); this file is plain CommonJS and
// cannot import it.
const TEMPLATE_CAMPAIGN_ID = 'b0000000-0000-0000-0000-00000000c001';
const TEMPLATE_CAMPAIGN_NAME = '__bonus_template_library__';

const TEMPLATE_ROLE_NAME = 'Bonus Template Library Service';

// Service actor only — no passwordHash, so it can never sign in.
const TEMPLATE_USER_ID = 'b0000000-0000-0000-0000-0000000000a1';
const TEMPLATE_USERNAME = '__bonus_template_library_service__';

// Used when a catalog entry does not name its own gameType — the catalog is
// WHEEL-only today, but a second game type just adds entries with their own
// `gameType`, no change to the code below.
const DEFAULT_GAME_TYPE = 'WHEEL';

// Each entry is kept in sync with GAME_TYPE_REGISTRY[gameType]
// (pwa-shared/src/constants/game-type-registry.ts): `config` mirrors
// specificSchema, `bonus` mirrors specificContentSchema. Values are real and
// ready to use — "Create from catalog" without edits must yield a working bonus.
const sections = (values) => values.map((valueRaw) => ({ valueRaw }));

const WHEEL_PALETTES = {
  'Book of Dead': {
    base: '#8a2416',
    alt: '#dba762',
    accent: '#e0b04a',
    contrast: '#f6e3b4',
  },
  Joker: {
    base: '#7a0d2b',
    alt: '#4a061a',
    accent: '#f2c14e',
    contrast: '#f2c14e',
  },
  'Gates of Olympus': {
    base: '#5b1a8c',
    alt: '#2e0a42',
    accent: '#f2c14e',
    contrast: '#f472b6',
  },
  'Fantasy Fortune': {
    base: '#781f32',
    alt: '#2a0810',
    accent: '#e7ad43',
    contrast: '#f4d58d',
  },
};

const WHEEL_SHAPES = {
  Classic: { round: 'Solid', rect: 'Rounded', glow: [] },
  Neon: { round: 'Solid', rect: 'Pill', glow: ['rimGlow', 'pointerGlow'] },
  Carnival: { round: 'Bulbs', rect: 'Pill', glow: [] },
};

const wheelTheme = (paletteName, shapeName, overrides = {}) => {
  const palette = WHEEL_PALETTES[paletteName];
  const shape = WHEEL_SHAPES[shapeName];
  const glowFields = [
    'rimGlow',
    'sectorGlow',
    'hubGlow',
    'pointerGlow',
    'spinLabelGlow',
    'claimGlow',
    'modalGlow',
  ];

  return {
    palette: paletteName,
    shapePreset: shapeName,
    backgroundFill: palette.alt,
    rimFill: palette.base,
    rimBorderColor: palette.accent,
    sectorFillA: palette.base,
    sectorFillB: palette.alt,
    sectorTextColor: '#ffffff',
    sectorBorderColor: palette.accent,
    hubFill: palette.base,
    hubBorderColor: palette.accent,
    pointerFill: palette.accent,
    pointerBorderColor: palette.base,
    spinLabelFill: '#12100f',
    spinLabelTextColor: '#f5f0e6',
    spinLabelBorderColor: palette.accent,
    claimFill: palette.contrast,
    claimTextColor: palette.base,
    claimBorderColor: palette.accent,
    modalFill: palette.alt,
    modalBorderColor: palette.accent,
    rimShape: shape.round,
    sectorShape: shape.round,
    hubShape: shape.round,
    spinLabelShape: shape.rect,
    claimShape: shape.rect,
    modalShape: shape.rect === 'Pill' ? 'Rounded' : shape.rect,
    ...Object.fromEntries(glowFields.map((field) => [field, shape.glow.includes(field)])),
    ...overrides,
  };
};

const CATALOG = [
  {
    name: 'Book of Dead',
    legacyNames: ['Classic Fortune Wheel'],
    gameType: 'WHEEL',
    config: {
      winningSectionSpin1: 3,
      winningSectionSpin2: 7,
      ...wheelTheme('Book of Dead', 'Carnival'),
    },
    contents: [
      {
        locale: 'en',
        isDefault: true,
        bonus: {
          sections: sections(['10;20', '25;50', '50;100', '5;15', '100;200', '15;30', '75;150', '30;60']),
          sectionsTextRaw: 'FS;USD',
          spin1ButtonText: 'SPIN',
          spin2ButtonText: 'SPIN AGAIN',
          modalText: 'Congratulations! Your bonus is ready.',
          modalButtonText: 'CLAIM BONUS',
        },
      },
      {
        locale: 'es',
        isDefault: false,
        bonus: {
          sections: sections(['10;20', '25;50', '50;100', '5;15', '100;200', '15;30', '75;150', '30;60']),
          sectionsTextRaw: 'GT;USD',
          spin1ButtonText: 'GIRAR',
          spin2ButtonText: 'GIRAR DE NUEVO',
          modalText: '¡Felicidades! Tu bono está listo.',
          modalButtonText: 'RECIBIR BONO',
        },
      },
      {
        locale: 'pt',
        isDefault: false,
        bonus: {
          sections: sections(['10;20', '25;50', '50;100', '5;15', '100;200', '15;30', '75;150', '30;60']),
          sectionsTextRaw: 'GR;USD',
          spin1ButtonText: 'GIRAR',
          spin2ButtonText: 'GIRAR NOVAMENTE',
          modalText: 'Parabéns! O seu bónus está pronto.',
          modalButtonText: 'RECEBER BÓNUS',
        },
      },
    ],
  },
  {
    name: 'Joker',
    legacyNames: ['Golden Jackpot Wheel'],
    gameType: 'WHEEL',
    config: {
      winningSectionSpin1: 5,
      winningSectionSpin2: 2,
      ...wheelTheme('Joker', 'Carnival', {
        rimGlow: true,
        pointerGlow: true,
      }),
    },
    contents: [
      {
        locale: 'en',
        isDefault: true,
        bonus: {
          sections: sections(['50;100', '150;300', '200;400', '20;40', '500;1000', '80;160', '250;500', '120;240']),
          sectionsTextRaw: 'FS;USD',
          spin1ButtonText: 'SPIN TO WIN',
          spin2ButtonText: 'ONE MORE SPIN',
          modalText: 'Jackpot! Collect your reward now.',
          modalButtonText: 'COLLECT',
        },
      },
      {
        locale: 'es',
        isDefault: false,
        bonus: {
          sections: sections(['50;100', '150;300', '200;400', '20;40', '500;1000', '80;160', '250;500', '120;240']),
          sectionsTextRaw: 'GT;USD',
          spin1ButtonText: 'GIRA Y GANA',
          spin2ButtonText: 'UN GIRO MÁS',
          modalText: '¡Jackpot! Recoge tu premio ahora.',
          modalButtonText: 'RECOGER',
        },
      },
      {
        locale: 'pt',
        isDefault: false,
        bonus: {
          sections: sections(['50;100', '150;300', '200;400', '20;40', '500;1000', '80;160', '250;500', '120;240']),
          sectionsTextRaw: 'GR;USD',
          spin1ButtonText: 'GIRE E GANHE',
          spin2ButtonText: 'MAIS UM GIRO',
          modalText: 'Jackpot! Recolha a sua recompensa agora.',
          modalButtonText: 'RECOLHER',
        },
      },
    ],
  },
  {
    name: 'Gates of Olympus',
    legacyNames: ['Neon Spin Wheel'],
    gameType: 'WHEEL',
    config: {
      winningSectionSpin1: 8,
      winningSectionSpin2: 4,
      ...wheelTheme('Gates of Olympus', 'Classic', {
        rimGlow: true,
        sectorGlow: true,
      }),
    },
    contents: [
      {
        locale: 'en',
        isDefault: true,
        bonus: {
          sections: sections(['5;10', '15;25', '30;45', '10;20', '60;90', '20;35', '45;70', '25;40']),
          sectionsTextRaw: 'FS;FS',
          spin1ButtonText: 'TAP TO SPIN',
          spin2ButtonText: 'SPIN #2',
          modalText: 'Your free spins are waiting for you.',
          modalButtonText: 'GET FREE SPINS',
        },
      },
      {
        locale: 'es',
        isDefault: false,
        bonus: {
          sections: sections(['5;10', '15;25', '30;45', '10;20', '60;90', '20;35', '45;70', '25;40']),
          sectionsTextRaw: 'GT;GT',
          spin1ButtonText: 'TOCA PARA GIRAR',
          spin2ButtonText: 'GIRO #2',
          modalText: 'Tus giros gratis te están esperando.',
          modalButtonText: 'OBTENER GIROS',
        },
      },
      {
        locale: 'pt',
        isDefault: false,
        bonus: {
          sections: sections(['5;10', '15;25', '30;45', '10;20', '60;90', '20;35', '45;70', '25;40']),
          sectionsTextRaw: 'GR;GR',
          spin1ButtonText: 'TOQUE PARA GIRAR',
          spin2ButtonText: 'GIRO #2',
          modalText: 'As suas rodadas grátis estão à sua espera.',
          modalButtonText: 'OBTER RODADAS',
        },
      },
    ],
  },
  {
    name: 'Fantasy Fortune',
    gameType: 'WHEEL',
    config: {
      winningSectionSpin1: 4,
      winningSectionSpin2: 7,
      ...wheelTheme('Fantasy Fortune', 'Carnival', {
        rimGlow: true,
      }),
    },
    contents: [
      {
        locale: 'en',
        isDefault: true,
        bonus: {
          sections: sections(['25;50', '50;100', '75;150', '10;25', '100;250', '30;75', '150;300', '40;90']),
          sectionsTextRaw: 'FS;USD',
          spin1ButtonText: 'SPIN FOR FORTUNE',
          spin2ButtonText: 'SPIN AGAIN',
          modalText: 'The empress has revealed your royal reward.',
          modalButtonText: 'CLAIM REWARD',
        },
      },
      {
        locale: 'es',
        isDefault: false,
        bonus: {
          sections: sections(['25;50', '50;100', '75;150', '10;25', '100;250', '30;75', '150;300', '40;90']),
          sectionsTextRaw: 'GT;USD',
          spin1ButtonText: 'GIRA POR FORTUNA',
          spin2ButtonText: 'GIRA DE NUEVO',
          modalText: 'La emperatriz ha revelado tu recompensa real.',
          modalButtonText: 'RECIBIR PREMIO',
        },
      },
      {
        locale: 'pt',
        isDefault: false,
        bonus: {
          sections: sections(['25;50', '50;100', '75;150', '10;25', '100;250', '30;75', '150;300', '40;90']),
          sectionsTextRaw: 'GR;USD',
          spin1ButtonText: 'GIRE PELA FORTUNA',
          spin2ButtonText: 'GIRE NOVAMENTE',
          modalText: 'A imperatriz revelou a sua recompensa real.',
          modalButtonText: 'RECEBER PRÉMIO',
        },
      },
    ],
  },
];

const upsertTemplateCampaign = async () => {
  const campaign = await prisma.campaign.upsert({
    where: { name: TEMPLATE_CAMPAIGN_NAME },
    create: { id: TEMPLATE_CAMPAIGN_ID, name: TEMPLATE_CAMPAIGN_NAME },
    update: {},
  });
  return campaign.id;
};

// Role.id is an autoincrement Int and its name-uniqueness lives in partial DB
// indexes Prisma cannot express, so this is a find-then-create rather than upsert.
const upsertTemplateRole = async (campaignId) => {
  const existing = await prisma.role.findFirst({
    where: { name: TEMPLATE_ROLE_NAME, campaignId },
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
      campaignId,
      accessProfileId: accessProfile.id,
    },
  });
  return role.id;
};

// The actual access lever is UserProfile.scope = CAMPAIGN — a CAMPAIGN-scope actor
// is treated as Organization on every resource regardless of its role profile.
const upsertTemplateActor = async (campaignId, roleId) => {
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

  await prisma.campaignUser.upsert({
    where: { userProfileId: user.id },
    create: { userProfileId: user.id, campaignId, roleId },
    update: {},
  });

  return user.id;
};

// BonusPreset has no unique constraint on (campaignId, name) — find-then-write,
// same idempotency guarantee.
const upsertCatalogPreset = async (entry, campaignId, ownerId) => {
  const mainLocale = (entry.contents.find((c) => c.isDefault) || entry.contents[0]).locale;
  const knownNames = [entry.name, ...(entry.legacyNames || [])];
  const existing = await prisma.bonusPreset.findFirst({
    where: { campaignId, name: { in: knownNames } },
  });

  const data = {
    name: entry.name,
    gameType: entry.gameType || DEFAULT_GAME_TYPE,
    campaignId,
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

  const campaignId = await upsertTemplateCampaign();
  const roleId = await upsertTemplateRole(campaignId);
  const ownerId = await upsertTemplateActor(campaignId, roleId);

  let created = 0;
  for (const entry of CATALOG) {
    const result = await upsertCatalogPreset(entry, campaignId, ownerId);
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
