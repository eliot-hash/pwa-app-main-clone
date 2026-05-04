import type { CSSProperties } from "react";

/** Google Play brand colors — single source of truth */
export const GOOGLE_PLAY = {
  // Text
  textMuted: "#5f6368", // grey text (authors, dates, descriptions)
  textDark: "#202124", // near-black (large rating number, titles)

  // Brand greens
  green: "#01875f", // rating bar fill, install button
  greenDark: "#007a55", // circular progress stroke
  greenStar: "#3B8562", // filled star

  // Neutral
  starEmpty: "#D1D5DB", // empty star / gradient tail
  barBg: "#E8EAED", // rating bar background
  progressTrack: "#E5E7EB", // circular progress track
  divider: "rgb(232,234,237)",

  // Interactive backgrounds (used in className arbitrary values too)
  hoverBlue: "rgb(247,250,254)", // emerald-action hover
  hoverGrey: "rgb(245,245,245)", // neutral hover
  activeBg: "rgb(230,243,239)", // selected tab / vote button
  focusBg: "rgb(189,199,196)", // focus on active element

  // Install button
  installBg: "rgb(0,135,95)",
  installHover: "rgb(0,115,80)",
} as const;

export const CLAMP_LINES = 4;

export const FILTER_BUTTON_STYLE: CSSProperties = {
  fontFamily: '"Google Sans", Roboto, Arial, sans-serif',
  fontSize: "14px",
  fontWeight: 500,
  height: "32px",
  letterSpacing: ".25px",
  lineHeight: "18px",
};
