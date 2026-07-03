export interface Translatable {
  language: string;
  titleTemplate: string;
  bodyTemplate: string;
  isDefault: boolean;
}

/**
 * Picks the localization to deliver: exact match on the subscriber's primary
 * language subtag (e.g. `pt-BR` → `pt`), otherwise the `isDefault` translation,
 * otherwise the first available. Returns null only when there are none.
 */
export function pickTranslation<T extends Translatable>(
  translations: T[],
  lang?: string | null,
): T | null {
  if (!translations?.length) return null;

  const primary = (lang || '').toLowerCase().split(/[-_]/)[0];
  if (primary) {
    const exact = translations.find((t) => t.language.toLowerCase() === primary);
    if (exact) return exact;
  }
  return translations.find((t) => t.isDefault) ?? translations[0];
}
