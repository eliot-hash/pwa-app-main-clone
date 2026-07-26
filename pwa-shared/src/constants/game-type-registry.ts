import { WHEEL_PALETTE_NAMES } from "./wheel-theme";

export type FieldType = "select" | "number" | "text" | "pair" | "color";

export interface FieldDef {
  name: string;
  type: FieldType;
  label: string;
  options?: (string | number)[];
  repeat?: number;
}

export interface GameTypeDefinition {
  gameType: string;
  label: string;
  assetSlots: string[];
  specificSchema: FieldDef[];
  specificThemeSchema: FieldDef[];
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

export const GAME_TYPE_REGISTRY: Record<string, GameTypeDefinition> = {
  WHEEL: {
    gameType: "WHEEL",
    label: "Wheel of Fortune",
    assetSlots: [...WHEEL_ASSET_SLOTS],
    specificSchema: [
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
      },
    ],
    specificThemeSchema: [
      {
        name: "palette",
        type: "select",
        label: "Colour palette",
        options: WHEEL_PALETTE_NAMES,
      },
      { name: "sectorColorA", type: "color", label: "Sector colour A" },
      { name: "sectorColorB", type: "color", label: "Sector colour B" },
      { name: "accentColor", type: "color", label: "Accent colour" },
      {
        name: "rimStyle",
        type: "select",
        label: "Rim style",
        options: ["Solid", "Dashed", "Candy stripe", "Bulbs", "Neon glow"],
      },
      {
        name: "sectorStyle",
        type: "select",
        label: "Sector style",
        options: ["Flat", "Gradient", "Glass"],
      },
    ],
    specificContentSchema: [
      {
        name: "sections",
        type: "pair",
        label: 'Section values (per section, "10" or "10;20")',
        repeat: 8,
      },
      {
        name: "sectionsTextRaw",
        type: "pair",
        label: 'Spin result text, e.g. "FS;USD"',
      },
      { name: "spin1ButtonText", type: "text", label: "Spin 1 button text" },
      { name: "spin2ButtonText", type: "text", label: "Spin 2 button text" },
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
