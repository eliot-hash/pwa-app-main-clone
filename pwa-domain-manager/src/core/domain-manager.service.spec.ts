import { Test, TestingModule } from "@nestjs/testing";
import { DomainManagerService } from "./domain-manager.service";
import { DomainManagerRepository } from "./domain-manager.repository";
import { NamecheapService } from "./namecheap.service";
import { CloudflareService } from "./cloudflare.service";
import { BillingGrpcClient } from "./billing.grpc.client";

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
            update: jest.fn(),
          },
        },
        {
          provide: NamecheapService,
          useValue: {
            checkDomain: jest.fn(),
            purchaseDomain: jest.fn(),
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
          },
        },
      ],
    }).compile();

    service = module.get(DomainManagerService);
    repo = module.get(DomainManagerRepository) as jest.Mocked<DomainManagerRepository>;
    namecheap = module.get(NamecheapService) as jest.Mocked<NamecheapService>;
    cloudflare = module.get(CloudflareService) as jest.Mocked<CloudflareService>;
    billing = module.get(BillingGrpcClient) as jest.Mocked<BillingGrpcClient>;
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
    cloudflare.createZone.mockResolvedValue({ id: "zone-1", name_servers: ["ns1", "ns2"] } as any);
    cloudflare.getOriginIp.mockReturnValue("1.2.3.4");
    cloudflare.createDnsRecord.mockResolvedValue(undefined as any);
    cloudflare.updateSslMode.mockResolvedValue(undefined as any);
    namecheap.purchaseDomain.mockResolvedValue(undefined as any);
    billing.confirmDomainCharge.mockResolvedValue({ id: "op-1", status: "completed" });
    repo.findOneByHostname.mockResolvedValue({ id: "dom-1", hostname: "test.com" } as any);
    repo.update.mockResolvedValue({ id: "dom-1", hostname: "test.com", status: "staging" } as any);

    await service.purchaseDomain({ hostname: "test.com", teamId: "team-1" } as any, "owner-1");

    expect(billing.reserveDomainFunds).toHaveBeenCalledWith("team-1", "10.99", "dom-1");
    expect(billing.confirmDomainCharge).toHaveBeenCalledWith("res-1");
    expect(billing.refundDomainCharge).not.toHaveBeenCalled();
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
      service.purchaseDomain({ hostname: "test.com", teamId: "team-1" } as any, "owner-1"),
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
    cloudflare.createZone.mockResolvedValue({ id: "zone-1", name_servers: ["ns1", "ns2"] } as any);
    cloudflare.getOriginIp.mockReturnValue("1.2.3.4");
    cloudflare.createDnsRecord.mockResolvedValue(undefined as any);
    cloudflare.updateSslMode.mockResolvedValue(undefined as any);
    namecheap.purchaseDomain.mockRejectedValue(new Error("Namecheap failed"));
    billing.refundDomainCharge.mockResolvedValue({ id: "op-refund", status: "reversed" });

    await expect(
      service.purchaseDomain({ hostname: "test.com", teamId: "team-1" } as any, "owner-1"),
    ).rejects.toThrow("Namecheap failed");

    expect(billing.refundDomainCharge).toHaveBeenCalledWith("res-1");
    expect(billing.confirmDomainCharge).not.toHaveBeenCalled();
  });
});
