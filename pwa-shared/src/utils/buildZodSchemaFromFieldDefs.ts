import { FieldDef } from "../constants/game-type-registry";

export interface FieldDefValidationIssue {
  path: string;
  message: string;
}

export interface FieldDefValidationResult {
  success: boolean;
  errors: FieldDefValidationIssue[];
}

export const buildZodSchemaFromFieldDefs = (fields: FieldDef[]) => ({
  safeParse: (value: unknown): FieldDefValidationResult => {
    const errors: FieldDefValidationIssue[] = [];
    if (typeof value !== "object" || value === null || Array.isArray(value)) {
      return {
        success: false,
        errors: [{ path: "", message: "Expected an object" }],
      };
    }
    const obj = value as Record<string, unknown>;

    for (const field of fields) {
      const raw = obj[field.name];

      if (field.repeat) {
        if (
          !Array.isArray(raw) ||
          raw.length !== field.repeat ||
          raw.some(
            (entry: unknown) =>
              typeof entry !== "object" ||
              entry === null ||
              typeof (entry as Record<string, unknown>).valueRaw !== "string",
          )
        ) {
          errors.push({
            path: field.name,
            message: `Expected an array of ${field.repeat} { valueRaw: string } entries`,
          });
        }
        continue;
      }

      switch (field.type) {
        case "text":
        case "pair":
          if (typeof raw !== "string") {
            errors.push({ path: field.name, message: "Expected a string" });
          }
          break;
        case "number":
          if (typeof raw !== "number" || Number.isNaN(raw)) {
            errors.push({ path: field.name, message: "Expected a number" });
          }
          break;
        case "boolean": {
          if (typeof raw !== "boolean") {
            errors.push({
              path: field.name,
              message: "Expected true or false",
            });
          }
          break;
        }
        case "color": {
          if (typeof raw !== "string" || !/^#[0-9a-f]{6}$/.test(raw)) {
            errors.push({
              path: field.name,
              message: "Expected a #rrggbb colour",
            });
          }
          break;
        }
        case "select": {
          const options = field.options ?? [];
          const matches = options.some(
            (opt) => opt === raw || String(opt) === String(raw),
          );
          if (!matches) {
            errors.push({
              path: field.name,
              message: `Expected one of [${options.join(", ")}]`,
            });
          }
          break;
        }
      }
    }

    return { success: errors.length === 0, errors };
  },
});

export type FieldDefValidator = ReturnType<typeof buildZodSchemaFromFieldDefs>;

/** Validates `assetSlots`/`assetOverrides` keys against a game type's allowed slot set. */
export const validateAssetSlotKeys = (
  keys: string[],
  allowedSlots: string[],
): FieldDefValidationResult => {
  const allowed = new Set(allowedSlots);
  const errors: FieldDefValidationIssue[] = keys
    .filter((key) => !allowed.has(key))
    .map((key) => ({ path: key, message: `Unknown asset slot "${key}"` }));
  return { success: errors.length === 0, errors };
};
