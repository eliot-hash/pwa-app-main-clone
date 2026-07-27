import { createHash } from "crypto";

/**
 * Maps an identifier onto [0, mod) deterministically. Mirrors the Go router's
 * `userPosition` (pwa-router/src/router_split.go): md5 of the identifier, first
 * 8 hex chars parsed as an unsigned int, modulo `mod`. Keeping the exact same
 * math means a subscriber lands in the same weighted bucket the router would
 * pick for the same identifier.
 */
export function userPosition(identifier: string, mod: number): number {
  if (mod <= 0) return 0;
  const hex = createHash("md5").update(identifier).digest("hex").slice(0, 8);
  return parseInt(hex, 16) % mod;
}

/**
 * Deterministic weighted pick over `items` (stable order defined by the caller,
 * e.g. ORDER BY id). Walks cumulative weights and returns the first item whose
 * range contains the identifier's position — the same algorithm the router uses
 * to split PWA traffic. Weights < 1 are clamped to 1.
 */
export function pickWeighted<T extends { weight: number }>(
  identifier: string,
  items: T[],
): T | null {
  if (!items.length) return null;
  const normalized = items.map((i) => (i.weight < 1 ? { ...i, weight: 1 } : i));
  const total = normalized.reduce((sum, i) => sum + i.weight, 0);
  const pos = userPosition(identifier, total);
  let cumulative = 0;
  for (const it of normalized) {
    cumulative += it.weight;
    if (pos < cumulative) return it;
  }
  return normalized[normalized.length - 1];
}
