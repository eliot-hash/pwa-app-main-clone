import {
  DEFAULT_BUTTON_FILL_OPACITY,
  FILL_OPACITY_OPTIONS,
  WHEEL_BORDER_STYLES,
  WHEEL_CORNER_STYLES,
  WHEEL_PALETTE_NAMES,
  WHEEL_PANEL_CORNER_STYLES,
  WHEEL_SHAPE_PRESET_NAMES,
} from "./wheel-theme";

export type FieldType =
  | "select"
  | "number"
  | "text"
  | "pair"
  | "color"
  | "boolean";

export interface FieldDef {
  name: string;
  type: FieldType;
  label: string;
  options?: (string | number)[];
  optionLabels?: Record<string, string>;
  repeat?: number;
  defaultValue?: string | number | boolean;
  legacyDefaultValue?: string | number | boolean;
  min?: number;
  max?: number;
  visibleWhen?: {
    field: string;
    equals: string | number | boolean;
  };
  hiddenWhen?: {
    field: string;
    equals: string | number | boolean;
  };
}

/**
 * Groups theme fields by the element they style, so the form can render one block
 * per element and grey out what an upload into that element's slot takes over.
 *
 * `assetReplaces` is what artwork actually covers: usually just the fill, since a
 * border is drawn over the image and stays useful. "all" is for elements the
 * artwork replaces outright — a pointer image has no interior to fill, and a modal
 * frame defines the window's own geometry, so a CSS border would fight it.
 */
export interface ThemeGroup {
  key: string;
  label: string;
  assetSlot?: string;
  assetReplaces?: "all" | string[];
  assetOverrides?: Record<string, string | number | boolean>;
  assetDisables?: Record<string, string[]>;
  requiresAsset?: boolean;
  fields: string[];
}

export interface GameTypeDefinition {
  gameType: string;
  label: string;
  assetSlots: string[];
  specificSchema: FieldDef[];
  specificThemeSchema: FieldDef[];
  specificThemeGroups: ThemeGroup[];
  specificContentSchema: FieldDef[];
}

export const WHEEL_ASSET_SLOTS = [
  "background",
  "character",
  "leftLogo",
  "rightLogo",
  "decoration",
  "modalFrame",
  "wheelRim",
  "wheelFace",
  "spinLabelBackground",
  "wheelHub",
  "wheelPointer",
] as const;

const WHEEL_SECTION_OPTIONS = [1, 2, 3, 4, 5, 6, 7, 8];
export const WHEEL_FREE_SPIN_SECTION_INDICES = [4, 8] as const;

export const GAME_TYPE_REGISTRY: Record<string, GameTypeDefinition> = {
  WHEEL: {
    gameType: "WHEEL",
    label: "Wheel of Fortune",
    assetSlots: [...WHEEL_ASSET_SLOTS],
    specificSchema: [
      {
        name: "spinCount",
        type: "select",
        label: "Number of spins",
        options: [1, 2],
        defaultValue: 1,
        legacyDefaultValue: 2,
      },
      {
        name: "firstSpinResultType",
        type: "select",
        label: "First spin result",
        options: ["regular", "free_spin"],
        optionLabels: {
          regular: "Regular win",
          free_spin: "Free Spin",
        },
        defaultValue: "regular",
        visibleWhen: { field: "spinCount", equals: 2 },
      },
      {
        name: "winningSectionSpin1",
        type: "select",
        label: "Winning section — spin 1",
        options: WHEEL_SECTION_OPTIONS,
      },
      {
        name: "winningSectionSpin2",
        type: "select",
        label: "Winning section — spin 2",
        options: WHEEL_SECTION_OPTIONS,
        visibleWhen: { field: "spinCount", equals: 2 },
      },
    ],
    specificThemeSchema: [
      {
        name: "palette",
        type: "select",
        label: "Colour palette",
        options: WHEEL_PALETTE_NAMES,
      },
      {
        name: "shapePreset",
        type: "select",
        label: "Shape preset",
        options: WHEEL_SHAPE_PRESET_NAMES,
      },

      { name: "backgroundFill", type: "color", label: "Fill" },

      { name: "rimFill", type: "color", label: "Fill" },
      {
        name: "rimFillOpacity",
        type: "select",
        label: "Fill opacity",
        options: FILL_OPACITY_OPTIONS,
      },
      { name: "rimBorderColor", type: "color", label: "Border" },
      { name: "rimGlow", type: "boolean", label: "Glow" },
      {
        name: "rimShape",
        type: "select",
        label: "Border style",
        options: WHEEL_BORDER_STYLES,
      },

      { name: "sectorFillA", type: "color", label: "Fill — odd sections" },
      { name: "sectorFillB", type: "color", label: "Fill — even sections" },
      {
        name: "sectorTextColor",
        type: "color",
        label: "Text colour",
        defaultValue: "#ffffff",
      },
      {
        name: "sectorFillOpacity",
        type: "select",
        label: "Fill opacity",
        options: FILL_OPACITY_OPTIONS,
      },
      { name: "sectorBorderColor", type: "color", label: "Divider" },
      { name: "sectorGlow", type: "boolean", label: "Glow" },
      {
        name: "sectorShape",
        type: "select",
        label: "Border style",
        options: WHEEL_BORDER_STYLES,
      },

      { name: "hubFill", type: "color", label: "Fill" },
      {
        name: "hubFillOpacity",
        type: "select",
        label: "Fill opacity",
        options: FILL_OPACITY_OPTIONS,
      },
      { name: "hubBorderColor", type: "color", label: "Border" },
      { name: "hubGlow", type: "boolean", label: "Glow" },
      {
        name: "hubShape",
        type: "select",
        label: "Border style",
        options: WHEEL_BORDER_STYLES,
      },

      { name: "pointerFill", type: "color", label: "Fill" },
      { name: "pointerBorderColor", type: "color", label: "Outline" },
      { name: "pointerGlow", type: "boolean", label: "Glow" },

      { name: "spinLabelFill", type: "color", label: "Fill" },
      { name: "spinLabelTextColor", type: "color", label: "Text" },
      {
        name: "spinLabelFillOpacity",
        type: "select",
        label: "Fill opacity",
        options: FILL_OPACITY_OPTIONS,
        defaultValue: DEFAULT_BUTTON_FILL_OPACITY,
      },
      { name: "spinLabelBorderColor", type: "color", label: "Border" },
      { name: "spinLabelGlow", type: "boolean", label: "Glow" },
      {
        name: "spinLabelShape",
        type: "select",
        label: "Corners",
        options: WHEEL_CORNER_STYLES,
      },

      { name: "claimFill", type: "color", label: "Fill" },
      { name: "claimTextColor", type: "color", label: "Text" },
      {
        name: "claimFillOpacity",
        type: "select",
        label: "Fill opacity",
        options: FILL_OPACITY_OPTIONS,
        defaultValue: DEFAULT_BUTTON_FILL_OPACITY,
      },
      { name: "claimBorderColor", type: "color", label: "Border" },
      { name: "claimGlow", type: "boolean", label: "Glow" },
      {
        name: "claimShape",
        type: "select",
        label: "Corners",
        options: WHEEL_CORNER_STYLES,
      },

      { name: "modalFill", type: "color", label: "Fill" },
      {
        name: "modalFillOpacity",
        type: "select",
        label: "Fill opacity",
        options: FILL_OPACITY_OPTIONS,
      },
      { name: "modalBorderColor", type: "color", label: "Border" },
      { name: "modalGlow", type: "boolean", label: "Glow" },
      {
        name: "modalShape",
        type: "select",
        label: "Corners",
        options: WHEEL_PANEL_CORNER_STYLES,
      },

      {
        name: "decorationVisible",
        type: "boolean",
        label: "Show above the spin button",
        defaultValue: true,
      },
    ],
    specificThemeGroups: [
      {
        key: "background",
        label: "Background",
        assetSlot: "background",
        assetReplaces: "all",
        fields: ["backgroundFill"],
      },
      {
        key: "rim",
        label: "Wheel rim",
        assetSlot: "wheelRim",
        assetReplaces: "all",
        assetOverrides: { sectorShape: "None" },
        fields: [
          "rimFill",
          "rimFillOpacity",
          "rimBorderColor",
          "rimGlow",
          "rimShape",
        ],
      },
      {
        key: "sectors",
        label: "Sections",
        assetSlot: "wheelFace",
        assetReplaces: [
          "sectorFillA",
          "sectorFillB",
          "sectorFillOpacity",
          "sectorBorderColor",
          "sectorGlow",
          "sectorShape",
        ],
        assetOverrides: { sectorShape: "None" },
        assetDisables: { wheelRim: ["sectorShape"] },
        fields: [
          "sectorFillA",
          "sectorFillB",
          "sectorFillOpacity",
          "sectorTextColor",
          "sectorBorderColor",
          "sectorGlow",
          "sectorShape",
        ],
      },
      {
        key: "hub",
        label: "Centre hub",
        assetSlot: "wheelHub",
        assetReplaces: [
          "hubFill",
          "hubFillOpacity",
          "hubBorderColor",
          "hubGlow",
          "hubShape",
        ],
        assetOverrides: { hubShape: "None" },
        fields: [
          "hubFill",
          "hubFillOpacity",
          "hubBorderColor",
          "hubGlow",
          "hubShape",
        ],
      },
      {
        key: "pointer",
        label: "Pointer",
        assetSlot: "wheelPointer",
        assetReplaces: "all",
        fields: ["pointerFill", "pointerBorderColor", "pointerGlow"],
      },
      {
        key: "spinLabel",
        label: "Spin button",
        assetSlot: "spinLabelBackground",
        assetReplaces: ["spinLabelFill"],
        fields: [
          "spinLabelFill",
          "spinLabelFillOpacity",
          "spinLabelTextColor",
          "spinLabelBorderColor",
          "spinLabelGlow",
          "spinLabelShape",
        ],
      },
      // The claim button has no asset slot, so its styling is never overridden.
      {
        key: "claim",
        label: "Claim button",
        fields: [
          "claimFill",
          "claimFillOpacity",
          "claimTextColor",
          "claimBorderColor",
          "claimGlow",
          "claimShape",
        ],
      },
      {
        key: "modal",
        label: "Win modal",
        assetSlot: "modalFrame",
        assetReplaces: "all",
        fields: [
          "modalFill",
          "modalFillOpacity",
          "modalBorderColor",
          "modalGlow",
          "modalShape",
        ],
      },
      {
        key: "decoration",
        label: "Decoration",
        assetSlot: "decoration",
        requiresAsset: true,
        fields: ["decorationVisible"],
      },
    ],
    specificContentSchema: [
      {
        name: "sections",
        type: "pair",
        label: "Section rewards",
        repeat: 8,
      },
      {
        name: "sectionsTextRaw",
        type: "pair",
        label: "Reward unit",
      },
      { name: "spinButtonText", type: "text", label: "Spin button text" },
      { name: "modalText", type: "text", label: "Modal text" },
      {
        name: "modalButtonText",
        type: "text",
        label: "Modal button text (claim)",
      },
    ],
  },
};

export const isKnownGameType = (gameType: string): boolean =>
  Object.prototype.hasOwnProperty.call(GAME_TYPE_REGISTRY, gameType);
