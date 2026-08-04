import { GeoDecisionRepository } from "./geo-decision.repository";

describe("GeoDecisionRepository", () => {
  const findUnique = jest.fn();
  const repo = new GeoDecisionRepository({
    domain: { findUnique },
  } as any);

  beforeEach(() => findUnique.mockReset());

  it("returns the cloak config's allowed geos, uppercased", async () => {
    findUnique.mockResolvedValue({
      pwaApp: {
        isDeleted: false,
        cloakConfig: { allowedGeos: ["us", "ca"], isDeleted: false },
      },
    });

    await expect(repo.allowedGeosForHost("a.app")).resolves.toEqual([
      "US",
      "CA",
    ]);
  });

  it("allows every country when the PWA has no cloak config", async () => {
    findUnique.mockResolvedValue({
      pwaApp: { isDeleted: false, cloakConfig: null },
    });

    await expect(repo.allowedGeosForHost("a.app")).resolves.toEqual([]);
  });

  it("allows every country when the selected cloak config is soft-deleted", async () => {
    findUnique.mockResolvedValue({
      pwaApp: {
        isDeleted: false,
        cloakConfig: { allowedGeos: ["US"], isDeleted: true },
      },
    });

    await expect(repo.allowedGeosForHost("a.app")).resolves.toEqual([]);
  });

  it("returns null for an unknown or deleted host so the caller does not block", async () => {
    findUnique.mockResolvedValue(null);
    await expect(repo.allowedGeosForHost("nope.app")).resolves.toBeNull();

    findUnique.mockResolvedValue({
      pwaApp: { isDeleted: true, cloakConfig: { allowedGeos: ["US"] } },
    });
    await expect(repo.allowedGeosForHost("gone.app")).resolves.toBeNull();
  });
});
