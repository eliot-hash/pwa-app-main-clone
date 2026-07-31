import { RpcException } from "@nestjs/microservices";
import { PwaManagerRepository } from "./pwa-manager.repository";

// Unit test for resolvePixelTokenIds: the panel sends `pixelIds` as either the
// token uuid or the numeric Facebook pixelId ("ID" column). Both must resolve
// to the token uuid used by the pwa_pixels FK; anything else must raise a clean
// INVALID_ARGUMENT instead of a raw FK violation. No DB — tx is mocked.
describe("PwaManagerRepository.resolvePixelTokenIds", () => {
  const UUID_A = "c89ba3cb-9899-450a-adff-92a775a3f79d";
  const UUID_B = "1214c50c-afda-4812-8b8e-dc18191c01fe";
  const ORG = "org-1";

  const makeRepo = (rows: { id: string; pixelId: bigint | null }[]) => {
    const findMany = jest.fn().mockResolvedValue(rows);
    const tx = { pixelToken: { findMany } } as any;
    const repo = new PwaManagerRepository({} as any);
    const call = (entries: string[]) =>
      (repo as any).resolvePixelTokenIds(tx, entries, ORG);
    return { call, findMany };
  };

  it("resolves a numeric pixelId to the token uuid", async () => {
    const { call } = makeRepo([{ id: UUID_A, pixelId: 686686787879n }]);
    await expect(call(["686686787879"])).resolves.toEqual([UUID_A]);
  });

  it("passes a token uuid through unchanged", async () => {
    const { call } = makeRepo([{ id: UUID_A, pixelId: 735211609874332n }]);
    await expect(call([UUID_A])).resolves.toEqual([UUID_A]);
  });

  it("resolves a mix of uuid and numeric, de-duplicated", async () => {
    const { call } = makeRepo([
      { id: UUID_A, pixelId: 686686787879n },
      { id: UUID_B, pixelId: 111n },
    ]);
    await expect(call([UUID_A, "686686787879", "111"])).resolves.toEqual([
      UUID_A,
      UUID_B,
    ]);
  });

  it("throws INVALID_ARGUMENT listing unresolved entries", async () => {
    const { call } = makeRepo([{ id: UUID_A, pixelId: 686686787879n }]);
    await expect(call(["686686787879", "999999999999"])).rejects.toBeInstanceOf(
      RpcException,
    );
    await call(["999999999999"]).catch((e: RpcException) => {
      expect((e.getError() as any).message).toContain("999999999999");
    });
  });

  it("returns [] for empty input without querying", async () => {
    const { call, findMany } = makeRepo([]);
    await expect(call([])).resolves.toEqual([]);
    expect(findMany).not.toHaveBeenCalled();
  });
});
