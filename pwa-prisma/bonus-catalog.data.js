'use strict';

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

const OPAQUE_FILL_OPACITY = 100;
const BUTTON_FILL_OPACITY = 80;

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
    rimFillOpacity: OPAQUE_FILL_OPACITY,
    rimBorderColor: palette.accent,
    sectorFillA: palette.base,
    sectorFillB: palette.alt,
    sectorTextColor: '#ffffff',
    sectorFillOpacity: OPAQUE_FILL_OPACITY,
    sectorBorderColor: palette.accent,
    hubFill: palette.base,
    hubFillOpacity: OPAQUE_FILL_OPACITY,
    hubBorderColor: palette.accent,
    pointerFill: palette.accent,
    pointerBorderColor: palette.base,
    spinLabelFill: '#12100f',
    spinLabelTextColor: '#f5f0e6',
    spinLabelFillOpacity: BUTTON_FILL_OPACITY,
    spinLabelBorderColor: palette.accent,
    claimFill: palette.contrast,
    claimTextColor: palette.base,
    claimFillOpacity: BUTTON_FILL_OPACITY,
    claimBorderColor: palette.accent,
    modalFill: palette.alt,
    modalFillOpacity: OPAQUE_FILL_OPACITY,
    modalBorderColor: palette.accent,
    decorationVisible: true,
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
      spinCount: 2,
      firstSpinResultType: 'free_spin',
      winningSectionSpin1: 4,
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
          spinButtonText: 'SPIN',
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
          spinButtonText: 'GIRAR',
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
          spinButtonText: 'GIRAR',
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
      spinCount: 2,
      firstSpinResultType: 'free_spin',
      winningSectionSpin1: 4,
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
          spinButtonText: 'SPIN TO WIN',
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
          spinButtonText: 'GIRA Y GANA',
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
          spinButtonText: 'GIRE E GANHE',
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
      spinCount: 2,
      firstSpinResultType: 'regular',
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
          spinButtonText: 'TAP TO SPIN',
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
          spinButtonText: 'TOCA PARA GIRAR',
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
          spinButtonText: 'TOQUE PARA GIRAR',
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
      spinCount: 2,
      firstSpinResultType: 'free_spin',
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
          spinButtonText: 'SPIN FOR FORTUNE',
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
          spinButtonText: 'GIRA POR FORTUNA',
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
          spinButtonText: 'GIRE PELA FORTUNA',
          modalText: 'A imperatriz revelou a sua recompensa real.',
          modalButtonText: 'RECEBER PRÉMIO',
        },
      },
    ],
  },
];

module.exports = { DEFAULT_GAME_TYPE, CATALOG };
