import { buildZodSchemaFromFieldDefs } from "./buildZodSchemaFromFieldDefs";
import { FieldDef } from "../constants/game-type-registry";

describe("buildZodSchemaFromFieldDefs — color fields", () => {
  const fields: FieldDef[] = [
    { name: "sectorColorA", type: "color", label: "Sector colour A" },
  ];

  it("accepts a lowercase 6-digit hex colour", () => {
    expect(
      buildZodSchemaFromFieldDefs(fields).safeParse({
        sectorColorA: "#01875f",
      }),
    ).toEqual({ success: true, errors: [] });
  });

  it("rejects a value that is not a hex colour", () => {
    const result = buildZodSchemaFromFieldDefs(fields).safeParse({
      sectorColorA: "rgb(1,2,3)",
    });

    expect(result.success).toBe(false);
    expect(result.errors[0].path).toBe("sectorColorA");
  });

  it("rejects a missing colour", () => {
    expect(buildZodSchemaFromFieldDefs(fields).safeParse({}).success).toBe(
      false,
    );
  });
});

describe("buildZodSchemaFromFieldDefs — boolean fields", () => {
  const fields: FieldDef[] = [
    { name: "rimGlow", type: "boolean", label: "Glow" },
  ];

  it.each([true, false])("accepts %s", (value) => {
    expect(
      buildZodSchemaFromFieldDefs(fields).safeParse({ rimGlow: value }),
    ).toEqual({
      success: true,
      errors: [],
    });
  });

  it("rejects a string that merely looks boolean", () => {
    const result = buildZodSchemaFromFieldDefs(fields).safeParse({
      rimGlow: "true",
    });

    expect(result.success).toBe(false);
    expect(result.errors[0].path).toBe("rimGlow");
  });

  it("rejects a missing value", () => {
    expect(buildZodSchemaFromFieldDefs(fields).safeParse({}).success).toBe(
      false,
    );
  });
});
