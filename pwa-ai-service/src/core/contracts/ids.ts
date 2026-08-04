/**
 * ADR-03: контракт на рівні capability, не моделей.
 * Нова можливість = нова вузька capability, а не розширення наявної.
 */
export const CAPABILITY_IDS = [
  "image.generate",
  "text.generate",
  "text.translate",
  "comments.generate",
  "vision.extract",
] as const;

export type CapabilityId = (typeof CAPABILITY_IDS)[number];

/** ADR-11: класи SLA ізолюються фізично окремими чергами/воркерами. */
export type Sla = "interactive" | "standard" | "bulk";

/** Логічне імʼя адаптера в реєстрі: `<provider>/<name>`, напр. `gemini/image`. */
export type AdapterKey = string;
