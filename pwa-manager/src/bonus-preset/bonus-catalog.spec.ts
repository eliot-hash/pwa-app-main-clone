import { CATALOG } from "../../../pwa-prisma/bonus-catalog.data";
import {
  GAME_TYPE_REGISTRY,
  buildZodSchemaFromFieldDefs,
} from "../../../pwa-shared/src";

const entries = CATALOG.map((entry) => [entry.name, entry] as const);

describe("bonus preset catalog — stays in sync with GAME_TYPE_REGISTRY", () => {
  it("is not empty", () => {
    expect(CATALOG.length).toBeGreaterThan(0);
  });

  it.each(entries)("%s — gameType is registered", (_name, entry) => {
    expect(GAME_TYPE_REGISTRY[entry.gameType]).toBeDefined();
  });

  it.each(entries)("%s — config passes the game type validator", (_name, entry) => {
    const definition = GAME_TYPE_REGISTRY[entry.gameType];
    const result = buildZodSchemaFromFieldDefs([
      ...definition.specificSchema,
      ...definition.specificThemeSchema,
    ]).safeParse(entry.config);

    expect(result.errors).toEqual([]);
    expect(result.success).toBe(true);
  });

  it.each(entries)("%s — config carries no unregistered field", (_name, entry) => {
    const definition = GAME_TYPE_REGISTRY[entry.gameType];
    const known = [
      ...definition.specificSchema,
      ...definition.specificThemeSchema,
    ].map((field) => field.name);

    expect(Object.keys(entry.config).filter((key) => !known.includes(key))).toEqual(
      [],
    );
  });

  it.each(entries)("%s — every locale's bonus passes the content validator", (_name, entry) => {
    const definition = GAME_TYPE_REGISTRY[entry.gameType];

    for (const content of entry.contents) {
      const result = buildZodSchemaFromFieldDefs(
        definition.specificContentSchema,
      ).safeParse(content.bonus);

      expect({ locale: content.locale, errors: result.errors }).toEqual({
        locale: content.locale,
        errors: [],
      });
    }
  });

  it.each(entries)("%s — has exactly one default locale", (_name, entry) => {
    expect(entry.contents.filter((content) => content.isDefault)).toHaveLength(1);
  });

  it.each(entries)("%s — locales are unique", (_name, entry) => {
    const locales = entry.contents.map((content) => content.locale);
    expect(new Set(locales).size).toBe(locales.length);
  });
});
