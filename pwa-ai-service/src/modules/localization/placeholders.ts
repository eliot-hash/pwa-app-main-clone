/**
 * Розділ 9, Localization: розбіжність набору плейсхолдерів на виході —
 * помилка, а не результат. Це частина постумови text.translate.
 */

const PLACEHOLDER_RE = /\{[a-zA-Z0-9_,\s#]+\}|<\/?[a-zA-Z][^>]*>|%[sd]/g;

export function extractPlaceholders(text: string): string[] {
  return (text.match(PLACEHOLDER_RE) ?? []).sort();
}

export function placeholdersMatch(source: string, translated: string): boolean {
  const a = extractPlaceholders(source);
  const b = extractPlaceholders(translated);
  return a.length === b.length && a.every((v, i) => v === b[i]);
}
