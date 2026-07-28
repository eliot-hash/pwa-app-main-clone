/**
 * A palette supplies four roles rather than a colour per element: naming every
 * element would make each palette a 16-entry object that has to be revisited
 * whenever an element is added.
 */
export interface WheelPalette {
  base: string;
  alt: string;
  accent: string;
  contrast: string;
}

// base/alt are always dark variations of one tone, because section values are
// drawn as white text over them; accent is their warm or cold opposite so a
// border reads against both.
export const WHEEL_PALETTES: Record<string, WheelPalette> = {
  "Casino Royale": {
    base: "#7a0d2b",
    alt: "#4a061a",
    accent: "#f2c14e",
    contrast: "#f2c14e",
  },
  "Neon Arcade": {
    base: "#1b1040",
    alt: "#2d1a63",
    accent: "#22d3ee",
    contrast: "#f472b6",
  },
  "Tropical Punch": {
    base: "#0f766e",
    alt: "#115e59",
    accent: "#fbbf24",
    contrast: "#fb7185",
  },
  "Golden Emerald": {
    base: "#064e3b",
    alt: "#065f46",
    accent: "#fcd34d",
    contrast: "#fcd34d",
  },
  "Candy Pop": {
    base: "#be185d",
    alt: "#831843",
    accent: "#fde047",
    contrast: "#34d399",
  },
  "Midnight Gold": {
    base: "#111827",
    alt: "#1f2937",
    accent: "#d4af37",
    contrast: "#d4af37",
  },
};

export const WHEEL_PALETTE_NAMES = Object.keys(WHEEL_PALETTES);

// Border thickness is fixed in the template, so these only pick the pattern.
// A round element takes a border pattern and a rectangular one a corner
// treatment — a corner radius means nothing on a circle, a bulb pattern nothing
// on a button. Glow is deliberately absent from both: it is an effect on the
// border colour, not a pattern, so it lives in its own per-element toggle and
// can be combined with any of these.
export const WHEEL_BORDER_STYLES = ["None", "Solid", "Dashed", "Bulbs"];

export const WHEEL_CORNER_STYLES = ["Square", "Rounded", "Pill", "Cut corners"];

export const WHEEL_PANEL_CORNER_STYLES = ["Square", "Rounded", "Cut corners"];

export const FILL_OPACITY_OPTIONS = [100, 90, 80, 70, 60, 50, 40, 0];

export const DEFAULT_BUTTON_FILL_OPACITY = 80;

export interface WheelShapePreset {
  round: string;
  rect: string;
  /** Glow field names the preset turns on; everything else it turns off. */
  glow: string[];
}

// A preset lights up accent elements only — glow everywhere reads as no accent
// at all, which is the whole point of having it per element.
export const WHEEL_SHAPE_PRESETS: Record<string, WheelShapePreset> = {
  Classic: { round: "Solid", rect: "Rounded", glow: [] },
  Neon: { round: "Solid", rect: "Pill", glow: ["rimGlow", "pointerGlow"] },
  Carnival: { round: "Bulbs", rect: "Pill", glow: [] },
  Sharp: { round: "Dashed", rect: "Square", glow: [] },
};

export const WHEEL_GLOW_FIELDS = [
  "rimGlow",
  "sectorGlow",
  "hubGlow",
  "pointerGlow",
  "spinLabelGlow",
  "claimGlow",
  "modalGlow",
];

export const WHEEL_SHAPE_PRESET_NAMES = Object.keys(WHEEL_SHAPE_PRESETS);

/** Spreads a palette's four roles across every element's colour fields. */
export const wheelPaletteToThemeValues = (
  palette: WheelPalette,
): Record<string, string> => ({
  backgroundFill: palette.alt,
  rimFill: palette.base,
  rimBorderColor: palette.accent,
  sectorFillA: palette.base,
  sectorFillB: palette.alt,
  sectorBorderColor: palette.accent,
  hubFill: palette.base,
  hubBorderColor: palette.accent,
  pointerFill: palette.accent,
  pointerBorderColor: palette.base,
  spinLabelFill: palette.contrast,
  spinLabelTextColor: palette.base,
  spinLabelBorderColor: palette.accent,
  claimFill: palette.contrast,
  claimTextColor: palette.base,
  claimBorderColor: palette.accent,
  modalFill: palette.alt,
  modalBorderColor: palette.accent,
});

/** Spreads a shape preset across every element's shape and glow fields. */
export const wheelShapePresetToThemeValues = (
  preset: WheelShapePreset,
): Record<string, string | boolean> => ({
  rimShape: preset.round,
  sectorShape: preset.round,
  hubShape: preset.round,
  spinLabelShape: preset.rect,
  claimShape: preset.rect,
  modalShape: WHEEL_PANEL_CORNER_STYLES.includes(preset.rect)
    ? preset.rect
    : "Rounded",
  ...Object.fromEntries(
    WHEEL_GLOW_FIELDS.map((field) => [field, preset.glow.includes(field)]),
  ),
});
