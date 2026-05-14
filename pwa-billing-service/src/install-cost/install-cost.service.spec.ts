import { Test, TestingModule } from "@nestjs/testing";
import { InstallCostService } from "./install-cost.service";
import { PrismaService } from "../../../pwa-prisma/src";
import Decimal from "decimal.js";

const mockPrisma = {
  installCostConfig: {
    findFirst: jest.fn(),
  },
};

describe("InstallCostService", () => {
  let service: InstallCostService;

  beforeEach(async () => {
    jest.clearAllMocks();
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        InstallCostService,
        { provide: PrismaService, useValue: mockPrisma },
      ],
    }).compile();
    service = module.get(InstallCostService);
  });

  it("should return global install cost", async () => {
    mockPrisma.installCostConfig.findFirst.mockResolvedValue({
      costPerInstall: new Decimal("0.02"),
      currency: "USD",
    });

    const result = await service.getInstallCost();

    expect(mockPrisma.installCostConfig.findFirst).toHaveBeenCalledWith({
      where: { scopeType: "global", scopeId: null },
    });
    expect(result.toString()).toBe("0.02");
  });

  it("should return zero when no config exists", async () => {
    mockPrisma.installCostConfig.findFirst.mockResolvedValue(null);

    const result = await service.getInstallCost();

    expect(result.toString()).toBe("0");
  });
});
