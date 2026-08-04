import { buildFieldDefsValidator } from "./buildFieldDefsValidator";
import { FieldDef, GAME_TYPE_REGISTRY } from "../constants/game-type-registry";

describe("buildFieldDefsValidator — color fields", () => {
  const fields: FieldDef[] = [
    { name: "sectorColorA", type: "color", label: "Sector colour A" },
  ];

  it("accepts a lowercase 6-digit hex colour", () => {
    expect(
      buildFieldDefsValidator(fields).safeParse({
        sectorColorA: "#01875f",
      }),
    ).toEqual({ success: true, errors: [] });
  });

  it("rejects a value that is not a hex colour", () => {
    const result = buildFieldDefsValidator(fields).safeParse({
      sectorColorA: "rgb(1,2,3)",
    });

    expect(result.success).toBe(false);
    expect(result.errors[0].path).toBe("sectorColorA");
  });

  it("rejects a missing colour", () => {
    expect(buildFieldDefsValidator(fields).safeParse({}).success).toBe(false);
  });
});

describe("buildFieldDefsValidator — bounded number fields", () => {
  const fields: FieldDef[] = [
    { name: "x", type: "number", label: "X", min: 5, max: 10 },
  ];

  it("accepts a value inside the bounds", () => {
    expect(buildFieldDefsValidator(fields).safeParse({ x: 7 })).toEqual({
      success: true,
      errors: [],
    });
  });

  it.each([5, 10])("accepts the boundary value %s", (value) => {
    expect(buildFieldDefsValidator(fields).safeParse({ x: value })).toEqual({
      success: true,
      errors: [],
    });
  });

  it("rejects a value below min", () => {
    const result = buildFieldDefsValidator(fields).safeParse({ x: 3 });

    expect(result.success).toBe(false);
    expect(result.errors[0].path).toBe("x");
  });

  it("rejects a value above max", () => {
    const result = buildFieldDefsValidator(fields).safeParse({ x: 15 });

    expect(result.success).toBe(false);
    expect(result.errors[0].path).toBe("x");
  });

  it("reports only the type error for a non-number value", () => {
    const result = buildFieldDefsValidator(fields).safeParse({ x: "7" });

    expect(result.errors).toEqual([
      { path: "x", message: "Expected a number" },
    ]);
  });
});

describe("buildFieldDefsValidator — unbounded number fields", () => {
  const fields: FieldDef[] = [{ name: "x", type: "number", label: "X" }];

  it.each([-1000, 0, 1000])(
    "accepts %s when no bounds are declared",
    (value) => {
      expect(buildFieldDefsValidator(fields).safeParse({ x: value })).toEqual({
        success: true,
        errors: [],
      });
    },
  );

  it("applies a lone min without requiring max", () => {
    const minOnly: FieldDef[] = [
      { name: "x", type: "number", label: "X", min: 0 },
    ];

    expect(buildFieldDefsValidator(minOnly).safeParse({ x: -1 }).success).toBe(
      false,
    );
    expect(buildFieldDefsValidator(minOnly).safeParse({ x: 1 }).success).toBe(
      true,
    );
  });
});

describe("buildFieldDefsValidator — existing WHEEL fields stay unbounded", () => {
  const wheelFields = GAME_TYPE_REGISTRY.WHEEL.specificSchema;
  const winningSectionSpin1 = wheelFields.find(
    (field) => field.name === "winningSectionSpin1",
  ) as FieldDef;

  it("declares no min/max on any WHEEL mechanics field", () => {
    expect(
      wheelFields.some(
        (field) => field.min !== undefined || field.max !== undefined,
      ),
    ).toBe(false);
  });

  it("still accepts a valid section index", () => {
    expect(
      buildFieldDefsValidator([winningSectionSpin1]).safeParse({
        winningSectionSpin1: 3,
      }),
    ).toEqual({ success: true, errors: [] });
  });

  it("still rejects an out-of-options section index", () => {
    expect(
      buildFieldDefsValidator([winningSectionSpin1]).safeParse({
        winningSectionSpin1: 99,
      }).success,
    ).toBe(false);
  });
});

describe("buildFieldDefsValidator — boolean fields", () => {
  const fields: FieldDef[] = [
    { name: "rimGlow", type: "boolean", label: "Glow" },
  ];

  it.each([true, false])("accepts %s", (value) => {
    expect(
      buildFieldDefsValidator(fields).safeParse({ rimGlow: value }),
    ).toEqual({
      success: true,
      errors: [],
    });
  });

  it("rejects a string that merely looks boolean", () => {
    const result = buildFieldDefsValidator(fields).safeParse({
      rimGlow: "true",
    });

    expect(result.success).toBe(false);
    expect(result.errors[0].path).toBe("rimGlow");
  });

  it("rejects a missing value", () => {
    expect(buildFieldDefsValidator(fields).safeParse({}).success).toBe(false);
  });
});
