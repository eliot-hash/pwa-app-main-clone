import { DomainManagerRepository } from "./domain-manager.repository";
import { Prisma } from "../../../pwa-prisma/src";

describe("DomainManagerRepository.findAll", () => {
  const findMany = jest.fn().mockResolvedValue([]);
  const count = jest.fn().mockResolvedValue(0);
  const repo = new DomainManagerRepository({
    domain: { findMany, count },
  } as any);

  beforeEach(() => {
    findMany.mockClear();
    count.mockClear();
  });

  // The page and the total must be computed from the very same predicate, or
  // the split exclusion would trim the rows while the count kept promising
  // pages of domains that are never returned.
  it("applies the identical where to both the page query and the count", async () => {
    const where: Prisma.DomainWhereInput = {
      AND: [
        { ownerId: "user-1" },
        { OR: [{ pwaSplit: { is: null } }, { pwaSplit: { isDeleted: true } }] },
      ],
    };

    await repo.findAll({ where, skip: 0, take: 10 });

    expect(findMany.mock.calls[0][0].where).toBe(where);
    expect(count.mock.calls[0][0].where).toBe(where);
  });
});
