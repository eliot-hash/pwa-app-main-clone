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
  "Book of Dead": {
    base: "#8a2416",
    alt: "#dba762",
    accent: "#e0b04a",
    contrast: "#f6e3b4",
  },
  Joker: {
    base: "#7a0d2b",
    alt: "#4a061a",
    accent: "#f2c14e",
    contrast: "#f2c14e",
  },
  "Gates of Olympus": {
    base: "#5b1a8c",
    alt: "#2e0a42",
    accent: "#f2c14e",
    contrast: "#f472b6",
  },
  "Fantasy Fortune": {
    base: "#781f32",
    alt: "#2a0810",
    accent: "#e7ad43",
    contrast: "#f4d58d",
  },
  "Big Bass": {
    base: "#f4b400",
    alt: "#1596d1",
    accent: "#c9822c",
    contrast: "#e63946",
  },
  "Tiger Fortune (Red)": {
    base: "#8c1c1c",
    alt: "#4a0d0d",
    accent: "#f2c14e",
    contrast: "#f2c14e",
  },
  "Tiger Fortune (Jade)": {
    base: "#8c1c1c",
    alt: "#0f4d3a",
    accent: "#f2c14e",
    contrast: "#f2c14e",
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

// Spin labels are black in every reference game regardless of theme, so their
// fill/text are fixed rather than pulled from the palette's contrast role.
const WHEEL_SPIN_LABEL_FILL = "#12100f";
const WHEEL_SPIN_LABEL_TEXT = "#f5f0e6";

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
  spinLabelFill: WHEEL_SPIN_LABEL_FILL,
  spinLabelTextColor: WHEEL_SPIN_LABEL_TEXT,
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
