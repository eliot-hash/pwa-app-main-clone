import { Test, TestingModule } from "@nestjs/testing";
import { DomainManagerService } from "./domain-manager.service";
import { DomainManagerRepository } from "./domain-manager.repository";
import { NamecheapService } from "./namecheap.service";
import { CloudflareService } from "./cloudflare.service";
import { BillingGrpcClient } from "./billing.grpc.client";
import {
  ScopeType,
  ResourceAccessLevel,
  UserPayload,
} from "../../../pwa-shared/src";

const makeUser = (
  scope: ScopeType,
  domainsAccess: ResourceAccessLevel,
  overrides: Partial<UserPayload> = {},
): UserPayload =>
  ({
    id: "user-1",
    email: null,
    username: "tester",
    scope,
    contextId: "ctx-1",
    access: { domainsAccess } as UserPayload["access"],
    ...overrides,
  }) as UserPayload;

// Every listing carries this clause: a domain whose split is alive is occupied
// and must not be offered, while a soft-deleted split must not hide its domain.
const NOT_HELD_BY_LIVE_SPLIT = {
  OR: [{ pwaSplit: { is: null } }, { pwaSplit: { isDeleted: true } }],
};

describe("DomainManagerService.purchaseDomain", () => {
  let service: DomainManagerService;
  let repo: jest.Mocked<DomainManagerRepository>;
  let namecheap: jest.Mocked<NamecheapService>;
  let cloudflare: jest.Mocked<CloudflareService>;
  let billing: jest.Mocked<BillingGrpcClient>;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        DomainManagerService,
        {
          provide: DomainManagerRepository,
          useValue: {
            create: jest.fn(),
            findOneByHostname: jest.fn(),
            findOne: jest.fn(),
            update: jest.fn(),
            findAll: jest.fn(),
            findOneScoped: jest.fn(),
            findOrganizationMemberIds: jest.fn().mockResolvedValue([]),
            findTeamMemberIds: jest.fn().mockResolvedValue([]),
          },
        },
        {
          provide: NamecheapService,
          useValue: {
            checkDomain: jest.fn(),
            purchaseDomain: jest.fn(),
            setCustomNameservers: jest.fn(),
          },
        },
        {
          provide: CloudflareService,
          useValue: {
            createZone: jest.fn(),
            getOriginIp: jest.fn(),
            createDnsRecord: jest.fn(),
            updateSslMode: jest.fn(),
          },
        },
        {
          provide: BillingGrpcClient,
          useValue: {
            reserveDomainFunds: jest.fn(),
            confirmDomainCharge: jest.fn(),
            refundDomainCharge: jest.fn(),
            reserveOrganizationDomainFunds: jest.fn(),
            confirmOrganizationDomainCharge: jest.fn(),
            refundOrganizationDomainCharge: jest.fn(),
          },
        },
      ],
    }).compile();

    service = module.get(DomainManagerService);
    repo = module.get(DomainManagerRepository);
    namecheap = module.get(NamecheapService);
    cloudflare = module.get(CloudflareService);
    billing = module.get(BillingGrpcClient);
  });

  it("should reserve funds, purchase domain, then confirm charge on success", async () => {
    namecheap.checkDomain.mockResolvedValue({
      hostname: "test.com",
      available: true,
      price: 10.99,
      currency: "USD",
      period: "1Y",
    });
    repo.create.mockResolvedValue({ id: "dom-1" } as any);
    billing.reserveDomainFunds.mockResolvedValue({
      reservationId: "res-1",
      balanceBefore: "50",
      balanceAfter: "39.01",
    });
    cloudflare.createZone.mockResolvedValue({
      id: "zone-1",
      name_servers: ["ns1", "ns2"],
    } as any);
    cloudflare.getOriginIp.mockReturnValue("1.2.3.4");
    cloudflare.createDnsRecord.mockResolvedValue(undefined as any);
    cloudflare.updateSslMode.mockResolvedValue(undefined as any);
    namecheap.purchaseDomain.mockResolvedValue(undefined as any);
    billing.confirmDomainCharge.mockResolvedValue({
      id: "op-1",
      status: "completed",
    });
    repo.findOneByHostname.mockResolvedValue({
      id: "dom-1",
      hostname: "test.com",
    } as any);
    repo.update.mockResolvedValue({
      id: "dom-1",
      hostname: "test.com",
      status: "staging",
    } as any);

    await service.purchaseDomain(
      { hostname: "test.com", teamId: "team-1" } as any,
      "owner-1",
    );

    expect(billing.reserveDomainFunds).toHaveBeenCalledWith(
      "team-1",
      "10.99",
      "test.com",
    );
    expect(billing.confirmDomainCharge).toHaveBeenCalledWith("res-1");
    expect(billing.refundDomainCharge).not.toHaveBeenCalled();
  });

  it("should persist teamId on the created domain when dto.teamId is provided", async () => {
    namecheap.checkDomain.mockResolvedValue({
      hostname: "test.com",
      available: true,
      price: 10.99,
      currency: "USD",
      period: "1Y",
    });
    repo.create.mockResolvedValue({ id: "dom-1" } as any);
    billing.reserveDomainFunds.mockResolvedValue({
      reservationId: "res-1",
      balanceBefore: "50",
      balanceAfter: "39.01",
    });
    cloudflare.createZone.mockResolvedValue({
      id: "zone-1",
      name_servers: ["ns1", "ns2"],
    } as any);
    cloudflare.getOriginIp.mockReturnValue("1.2.3.4");
    cloudflare.createDnsRecord.mockResolvedValue(undefined as any);
    cloudflare.updateSslMode.mockResolvedValue(undefined as any);
    namecheap.purchaseDomain.mockResolvedValue(undefined as any);
    billing.confirmDomainCharge.mockResolvedValue({
      id: "op-1",
      status: "completed",
    });
    repo.findOneByHostname
      .mockResolvedValueOnce(null) // no existing row yet, so purchaseDomain must create one
      .mockResolvedValue({ id: "dom-1", hostname: "test.com" } as any);
    repo.update.mockResolvedValue({
      id: "dom-1",
      hostname: "test.com",
      status: "staging",
    } as any);

    await service.purchaseDomain(
      { hostname: "test.com", teamId: "team-1" } as any,
      "owner-1",
    );

    expect(repo.create).toHaveBeenCalledWith(
      expect.objectContaining({ ownerId: "owner-1", teamId: "team-1" }),
    );
  });

  it("should not set teamId on the created domain when dto.teamId is absent", async () => {
    namecheap.checkDomain.mockResolvedValue({
      hostname: "test.com",
      available: true,
      price: 10.99,
      currency: "USD",
      period: "1Y",
    });
    repo.create.mockResolvedValue({ id: "dom-1" } as any);
    cloudflare.createZone.mockResolvedValue({
      id: "zone-1",
      name_servers: ["ns1", "ns2"],
    } as any);
    cloudflare.getOriginIp.mockReturnValue("1.2.3.4");
    cloudflare.createDnsRecord.mockResolvedValue(undefined as any);
    cloudflare.updateSslMode.mockResolvedValue(undefined as any);
    namecheap.purchaseDomain.mockResolvedValue(undefined as any);
    repo.findOneByHostname
      .mockResolvedValueOnce(null) // no existing row yet, so purchaseDomain must create one
      .mockResolvedValue({ id: "dom-1", hostname: "test.com" } as any);
    repo.update.mockResolvedValue({
      id: "dom-1",
      hostname: "test.com",
      status: "staging",
    } as any);

    await service.purchaseDomain({ hostname: "test.com" } as any, "owner-1");

    expect(repo.create).toHaveBeenCalledWith(
      expect.not.objectContaining({ teamId: expect.anything() }),
    );
  });

  it("should throw when balance is insufficient (FAILED_PRECONDITION)", async () => {
    namecheap.checkDomain.mockResolvedValue({
      hostname: "test.com",
      available: true,
      price: 10.99,
      currency: "USD",
      period: "1Y",
    });
    repo.create.mockResolvedValue({ id: "dom-1" } as any);
    billing.reserveDomainFunds.mockRejectedValue(
      new Error("Insufficient balance"),
    );

    await expect(
      service.purchaseDomain(
        { hostname: "test.com", teamId: "team-1" } as any,
        "owner-1",
      ),
    ).rejects.toThrow("Insufficient balance");

    expect(namecheap.purchaseDomain).not.toHaveBeenCalled();
    expect(billing.confirmDomainCharge).not.toHaveBeenCalled();
  });

  it("should refund reservation when Namecheap purchase fails", async () => {
    namecheap.checkDomain.mockResolvedValue({
      hostname: "test.com",
      available: true,
      price: 10.99,
      currency: "USD",
      period: "1Y",
    });
    repo.create.mockResolvedValue({ id: "dom-1" } as any);
    billing.reserveDomainFunds.mockResolvedValue({
      reservationId: "res-1",
      balanceBefore: "50",
      balanceAfter: "39.01",
    });
    cloudflare.createZone.mockResolvedValue({
      id: "zone-1",
      name_servers: ["ns1", "ns2"],
    } as any);
    cloudflare.getOriginIp.mockReturnValue("1.2.3.4");
    cloudflare.createDnsRecord.mockResolvedValue(undefined as any);
    cloudflare.updateSslMode.mockResolvedValue(undefined as any);
    namecheap.purchaseDomain.mockRejectedValue(new Error("Namecheap failed"));
    billing.refundDomainCharge.mockResolvedValue({
      id: "op-refund",
      status: "reversed",
    });

    await expect(
      service.purchaseDomain(
        { hostname: "test.com", teamId: "team-1" } as any,
        "owner-1",
      ),
    ).rejects.toThrow("Namecheap failed");

    expect(billing.refundDomainCharge).toHaveBeenCalledWith("res-1");
    expect(billing.confirmDomainCharge).not.toHaveBeenCalled();
  });

  it("should use organization balance when orgId is provided (CAMPAIGN scope)", async () => {
    namecheap.checkDomain.mockResolvedValue({
      hostname: "test.com",
      available: true,
      price: 10.99,
      currency: "USD",
      period: "1Y",
    });
    repo.create.mockResolvedValue({ id: "dom-1" } as any);
    billing.reserveOrganizationDomainFunds.mockResolvedValue({
      reservationId: "camp-res-1",
      balanceBefore: "100",
      balanceAfter: "89.01",
    });
    cloudflare.createZone.mockResolvedValue({
      id: "zone-1",
      name_servers: ["ns1", "ns2"],
    } as any);
    cloudflare.getOriginIp.mockReturnValue("1.2.3.4");
    cloudflare.createDnsRecord.mockResolvedValue(undefined as any);
    cloudflare.updateSslMode.mockResolvedValue(undefined as any);
    namecheap.purchaseDomain.mockResolvedValue(undefined as any);
    billing.confirmOrganizationDomainCharge.mockResolvedValue({
      id: "op-1",
      status: "completed",
    });
    repo.findOneByHostname.mockResolvedValue({
      id: "dom-1",
      hostname: "test.com",
    } as any);
    repo.update.mockResolvedValue({
      id: "dom-1",
      hostname: "test.com",
      status: "staging",
    } as any);

    await service.purchaseDomain(
      { hostname: "test.com", orgId: "camp-1" } as any,
      "owner-1",
    );

    expect(billing.reserveOrganizationDomainFunds).toHaveBeenCalledWith(
      "camp-1",
      "10.99",
      "test.com",
    );
    expect(billing.confirmOrganizationDomainCharge).toHaveBeenCalledWith(
      "camp-res-1",
    );
    expect(billing.reserveDomainFunds).not.toHaveBeenCalled();
    expect(billing.refundOrganizationDomainCharge).not.toHaveBeenCalled();
  });

  it("should refund organization reservation when Namecheap fails (CAMPAIGN scope)", async () => {
    namecheap.checkDomain.mockResolvedValue({
      hostname: "test.com",
      available: true,
      price: 10.99,
      currency: "USD",
      period: "1Y",
    });
    repo.create.mockResolvedValue({ id: "dom-1" } as any);
    billing.reserveOrganizationDomainFunds.mockResolvedValue({
      reservationId: "camp-res-1",
      balanceBefore: "100",
      balanceAfter: "89.01",
    });
    cloudflare.createZone.mockResolvedValue({
      id: "zone-1",
      name_servers: ["ns1", "ns2"],
    } as any);
    cloudflare.getOriginIp.mockReturnValue("1.2.3.4");
    cloudflare.createDnsRecord.mockResolvedValue(undefined as any);
    cloudflare.updateSslMode.mockResolvedValue(undefined as any);
    namecheap.purchaseDomain.mockRejectedValue(new Error("Namecheap failed"));
    billing.refundOrganizationDomainCharge.mockResolvedValue({
      id: "op-refund",
      status: "reversed",
    });

    await expect(
      service.purchaseDomain(
        { hostname: "test.com", orgId: "camp-1" } as any,
        "owner-1",
      ),
    ).rejects.toThrow("Namecheap failed");

    expect(billing.refundOrganizationDomainCharge).toHaveBeenCalledWith(
      "camp-res-1",
    );
    expect(billing.confirmOrganizationDomainCharge).not.toHaveBeenCalled();
    expect(billing.refundDomainCharge).not.toHaveBeenCalled();
  });

  it("should skip billing entirely when no teamId or orgId (SYSTEM scope)", async () => {
    namecheap.checkDomain.mockResolvedValue({
      hostname: "test.com",
      available: true,
      price: 10.99,
      currency: "USD",
      period: "1Y",
    });
    repo.create.mockResolvedValue({ id: "dom-1" } as any);
    cloudflare.createZone.mockResolvedValue({
      id: "zone-1",
      name_servers: ["ns1", "ns2"],
    } as any);
    cloudflare.getOriginIp.mockReturnValue("1.2.3.4");
    cloudflare.createDnsRecord.mockResolvedValue(undefined as any);
    cloudflare.updateSslMode.mockResolvedValue(undefined as any);
    namecheap.purchaseDomain.mockResolvedValue(undefined as any);
    repo.findOneByHostname.mockResolvedValue({
      id: "dom-1",
      hostname: "test.com",
    } as any);
    repo.update.mockResolvedValue({
      id: "dom-1",
      hostname: "test.com",
      status: "staging",
    } as any);

    await service.purchaseDomain({ hostname: "test.com" } as any, "owner-1");

    expect(billing.reserveDomainFunds).not.toHaveBeenCalled();
    expect(billing.reserveOrganizationDomainFunds).not.toHaveBeenCalled();
    expect(billing.confirmDomainCharge).not.toHaveBeenCalled();
    expect(billing.confirmOrganizationDomainCharge).not.toHaveBeenCalled();
  });

  describe("findAll scope filtering", () => {
    const captureWhere = () => {
      const call = (repo.findAll as jest.Mock).mock.calls[0][0];
      return call.where;
    };

    beforeEach(() => {
      repo.findAll.mockResolvedValue({ items: [], total: 0 } as any);
    });

    it("Own level restricts to domains the user owns", async () => {
      const user = makeUser(ScopeType.TEAM, ResourceAccessLevel.Own);

      await service.findAll({} as any, {} as any, user);

      expect(captureWhere().AND).toEqual([
        { ownerId: "user-1" },
        NOT_HELD_BY_LIVE_SPLIT,
      ]);
    });

    it("Team level matches the user's team OR owned domains (no teammates resolved)", async () => {
      const user = makeUser(ScopeType.TEAM, ResourceAccessLevel.Team, {
        contextId: "team-1",
      });

      await service.findAll({} as any, {} as any, user);

      expect(captureWhere().AND).toEqual([
        { OR: [{ teamId: "team-1" }, { ownerId: { in: ["user-1"] } }] },
        NOT_HELD_BY_LIVE_SPLIT,
      ]);
    });

    it("Team level also matches domains owned by any teammate, not just the requester", async () => {
      // Domain.teamId is almost never populated in practice (domains are
      // linked via ownerId), so without this a teammate's domain would be
      // invisible to the rest of the team.
      const user = makeUser(ScopeType.TEAM, ResourceAccessLevel.Team, {
        contextId: "team-1",
      });
      repo.findTeamMemberIds.mockResolvedValue(["user-1", "teammate-2"]);

      await service.findAll({} as any, {} as any, user);

      expect(repo.findTeamMemberIds).toHaveBeenCalledWith("team-1");
      expect(captureWhere().AND).toEqual([
        {
          OR: [
            { teamId: "team-1" },
            { ownerId: { in: ["user-1", "teammate-2"] } },
          ],
        },
        NOT_HELD_BY_LIVE_SPLIT,
      ]);
    });

    it("Organization level matches the organization's teams plus organization members' unclaimed domains", async () => {
      const user = makeUser(ScopeType.TEAM, ResourceAccessLevel.Organization, {
        contextId: "camp-1",
      });

      await service.findAll({} as any, {} as any, user);

      expect(captureWhere().AND).toEqual([
        {
          OR: [
            { team: { orgId: "camp-1" } },
            { teamId: null, ownerId: { in: ["user-1"] } },
          ],
        },
        NOT_HELD_BY_LIVE_SPLIT,
      ]);
    });

    it("Organization level also matches domains owned by any organization member, not just the requester", async () => {
      // Domain has no orgId column and teamId is almost never
      // populated, so without this a organization-mate's domain would be
      // invisible to the rest of the organization.
      const user = makeUser(ScopeType.TEAM, ResourceAccessLevel.Organization, {
        contextId: "camp-1",
      });
      repo.findOrganizationMemberIds.mockResolvedValue(["user-1", "mate-2"]);

      await service.findAll({} as any, {} as any, user);

      expect(repo.findOrganizationMemberIds).toHaveBeenCalledWith("camp-1");
      expect(captureWhere().AND).toEqual([
        {
          OR: [
            { team: { orgId: "camp-1" } },
            { teamId: null, ownerId: { in: ["user-1", "mate-2"] } },
          ],
        },
        NOT_HELD_BY_LIVE_SPLIT,
      ]);
    });

    it("Organization level for a TEAM-scope user resolves the organization via orgId, not the team's contextId", async () => {
      // contextId is the team id for TEAM scope, not the organization id — the
      // filter must use the separately-resolved orgId or it would
      // compare Domain's orgId to a team id and match nothing.
      const user = makeUser(ScopeType.TEAM, ResourceAccessLevel.Organization, {
        contextId: "team-1",
        orgId: "camp-1",
      });

      await service.findAll({} as any, {} as any, user);

      expect(repo.findOrganizationMemberIds).toHaveBeenCalledWith("camp-1");
      expect(captureWhere().AND).toEqual([
        {
          OR: [
            { team: { orgId: "camp-1" } },
            { teamId: null, ownerId: { in: ["user-1"] } },
          ],
        },
        NOT_HELD_BY_LIVE_SPLIT,
      ]);
    });

    it("None level throws PERMISSION_DENIED before querying", async () => {
      const user = makeUser(ScopeType.TEAM, ResourceAccessLevel.None);

      await expect(
        service.findAll({} as any, {} as any, user),
      ).rejects.toThrow();
      expect(repo.findAll).not.toHaveBeenCalled();
    });

    it("SYSTEM scope applies no scope filter, only the split exclusion", async () => {
      const user = makeUser(ScopeType.SYSTEM, ResourceAccessLevel.None);

      await service.findAll({} as any, {} as any, user);

      expect(captureWhere().AND).toEqual([NOT_HELD_BY_LIVE_SPLIT]);
    });
  });

  describe("findAll pwaAppId filtering", () => {
    const captureWhere = () => {
      const call = (repo.findAll as jest.Mock).mock.calls[0][0];
      return call.where;
    };

    beforeEach(() => {
      repo.findAll.mockResolvedValue({ items: [], total: 0 } as any);
    });

    it("general listing (no filters) shows domains regardless of pwaAppId", async () => {
      const user = makeUser(ScopeType.TEAM, ResourceAccessLevel.Own);

      await service.findAll({} as any, {} as any, user);

      expect(captureWhere().pwaAppId).toBeUndefined();
    });

    it("explicit pwaAppId still narrows the listing to that app's domain", async () => {
      const user = makeUser(ScopeType.TEAM, ResourceAccessLevel.Own);

      await service.findAll({} as any, { pwaAppId: "app-1" } as any, user);

      expect(captureWhere().pwaAppId).toBe("app-1");
    });
  });

  describe("findAll split exclusion", () => {
    const captureWhere = () => {
      const call = (repo.findAll as jest.Mock).mock.calls[0][0];
      return call.where;
    };

    // Evaluates the generated `pwaSplit` clause the way Prisma would, so the
    // three cases below assert behaviour and not just the literal shape.
    const listsDomain = (
      clause: any,
      split: { isDeleted: boolean } | null,
    ): boolean =>
      clause.OR.some((branch: any) =>
        "is" in branch.pwaSplit
          ? branch.pwaSplit.is === null && split === null
          : split !== null && split.isDeleted === branch.pwaSplit.isDeleted,
      );

    beforeEach(() => {
      repo.findAll.mockResolvedValue({ items: [], total: 0 } as any);
    });

    it("hides a domain held by a live split", async () => {
      const user = makeUser(ScopeType.SYSTEM, ResourceAccessLevel.None);

      await service.findAll({} as any, {} as any, user);

      const clause = captureWhere().AND.find((c: any) => c.OR?.[0]?.pwaSplit);
      expect(clause).toBeDefined();
      expect(listsDomain(clause, { isDeleted: false })).toBe(false);
    });

    it("still lists a domain whose split was soft-deleted", async () => {
      // PwaSplit.domainId is hard-`@unique` while deletes are soft, so a
      // deleted split keeps its row forever — its domain must stay available
      // instead of disappearing from the listing for good.
      const user = makeUser(ScopeType.SYSTEM, ResourceAccessLevel.None);

      await service.findAll({} as any, {} as any, user);

      const clause = captureWhere().AND.find((c: any) => c.OR?.[0]?.pwaSplit);
      expect(listsDomain(clause, { isDeleted: true })).toBe(true);
    });

    it("leaves a domain with no split untouched", async () => {
      const user = makeUser(ScopeType.SYSTEM, ResourceAccessLevel.None);

      await service.findAll({} as any, {} as any, user);

      const clause = captureWhere().AND.find((c: any) => c.OR?.[0]?.pwaSplit);
      expect(listsDomain(clause, null)).toBe(true);
    });

    it("keeps the scope filter alongside the split exclusion", async () => {
      const user = makeUser(ScopeType.TEAM, ResourceAccessLevel.Own);

      await service.findAll({} as any, {} as any, user);

      expect(captureWhere().AND).toEqual([
        { ownerId: "user-1" },
        NOT_HELD_BY_LIVE_SPLIT,
      ]);
    });
  });

  describe("findOne scope enforcement", () => {
    it("SYSTEM scope fetches the domain unscoped", async () => {
      const user = makeUser(ScopeType.SYSTEM, ResourceAccessLevel.None);
      repo.findOne.mockResolvedValue({ id: "dom-1" } as any);

      const result = await service.findOne("dom-1", user);

      expect(repo.findOne).toHaveBeenCalledWith("dom-1");
      expect(repo.findOneScoped).not.toHaveBeenCalled();
      expect(result).toEqual({ id: "dom-1" });
    });

    it("non-SYSTEM scope fetches through the scope filter", async () => {
      const user = makeUser(ScopeType.TEAM, ResourceAccessLevel.Own);
      repo.findOneScoped.mockResolvedValue({ id: "dom-1" } as any);

      const result = await service.findOne("dom-1", user);

      expect(repo.findOneScoped).toHaveBeenCalledWith("dom-1", {
        ownerId: "user-1",
      });
      expect(result).toEqual({ id: "dom-1" });
    });

    it("throws NotFoundException when the domain is outside the requester's scope", async () => {
      const user = makeUser(ScopeType.TEAM, ResourceAccessLevel.Own);
      repo.findOneScoped.mockResolvedValue(null);

      await expect(service.findOne("dom-1", user)).rejects.toThrow(
        `Domain dom-1 not found`,
      );
    });
  });
});
