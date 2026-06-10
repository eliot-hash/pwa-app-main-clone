import { RoleRepository } from "./role.repository";
import { ScopeType } from "../../../pwa-shared/src";

describe("RoleRepository.findAll", () => {
  let prisma: any;
  let repo: RoleRepository;
  let findManyArgs: any;

  beforeEach(() => {
    findManyArgs = undefined;
    prisma = {
      role: {
        findMany: jest.fn((args: any) => {
          findManyArgs = args;
          return Promise.resolve([]);
        }),
        count: jest.fn(() => Promise.resolve(0)),
      },
      $transaction: (ops: Promise<unknown>[]) => Promise.all(ops),
    };
    repo = new RoleRepository(prisma);
  });

  it("always excludes protected roles (Company owner) from the list", async () => {
    await repo.findAll(
      { limit: 10, offset: 0 },
      { userScope: ScopeType.CAMPAIGN, userContextId: "camp-1" },
    );

    expect(findManyArgs.where.AND).toContainEqual({ isProtected: false });
  });

  it("keeps the isProtected:false filter even with no scope filters", async () => {
    await repo.findAll({ limit: 10, offset: 0 }, {});
    expect(findManyArgs.where.AND).toContainEqual({ isProtected: false });
  });
});
