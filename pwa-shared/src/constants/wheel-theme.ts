export interface WheelPalette {
  sectorColorA: string;
  sectorColorB: string;
  accentColor: string;
}

export const WHEEL_PALETTES: Record<string, WheelPalette> = {
  Neon: {
    sectorColorA: "#12112b",
    sectorColorB: "#1b1a3f",
    accentColor: "#22d3ee",
  },
  "Gold Royal": {
    sectorColorA: "#12224a",
    sectorColorB: "#5b1230",
    accentColor: "#e6b422",
  },
  Candy: {
    sectorColorA: "#ff5d8f",
    sectorColorB: "#ffd166",
    accentColor: "#06d6a0",
  },
  Brand: {
    sectorColorA: "#01875f",
    sectorColorB: "#0b3a2c",
    accentColor: "#dde9e6",
  },
};

export const WHEEL_PALETTE_NAMES = Object.keys(WHEEL_PALETTES);
