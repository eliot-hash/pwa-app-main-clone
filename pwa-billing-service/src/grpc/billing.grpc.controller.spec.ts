import { Test, TestingModule } from "@nestjs/testing";
import { BillingGrpcController } from "./billing.grpc.controller";
import { BalanceService } from "../balance/balance.service";
import { BalanceOperationType } from "../../../pwa-prisma/src";
import Decimal from "decimal.js";

const mockBalanceService = {
  credit: jest.fn(),
  debit: jest.fn(),
  getTeamBalance: jest.fn(),
  getCampaignBalance: jest.fn(),
  getOperationsHistory: jest.fn(),
  reserveForDomain: jest.fn(),
  confirmDomainCharge: jest.fn(),
  refundDomainCharge: jest.fn(),
};

describe("BillingGrpcController", () => {
  let controller: BillingGrpcController;

  beforeEach(async () => {
    jest.clearAllMocks();
    const module: TestingModule = await Test.createTestingModule({
      controllers: [BillingGrpcController],
      providers: [{ provide: BalanceService, useValue: mockBalanceService }],
    }).compile();
    controller = module.get(BillingGrpcController);
  });

  describe("getTeamBalance", () => {
    it("should return balance as string", async () => {
      mockBalanceService.getTeamBalance.mockResolvedValue({
        teamId: "team-1",
        balance: new Decimal("150.50"),
        currency: "USD",
        updatedAt: new Date("2026-01-01"),
      });

      const result = await controller.getTeamBalance({ teamId: "team-1" });

      expect(result.balance).toBe("150.5");
      expect(result.currency).toBe("USD");
    });
  });

  describe("manualCredit", () => {
    it("should call credit and return operation response", async () => {
      const now = new Date();
      mockBalanceService.credit.mockResolvedValue({
        id: "op-1",
        type: BalanceOperationType.manual_credit,
        amount: new Decimal("100"),
        balanceBefore: new Decimal("50"),
        balanceAfter: new Decimal("150"),
        status: "completed",
        createdAt: now,
      });

      const result = await controller.manualCredit({
        teamId: "team-1",
        amount: "100",
        currency: "USD",
        reason: "Bonus",
        createdById: "admin-1",
      });

      expect(mockBalanceService.credit).toHaveBeenCalledWith(
        expect.objectContaining({
          teamId: "team-1",
          amount: new Decimal("100"),
          type: BalanceOperationType.manual_credit,
          createdById: "admin-1",
          reason: "Bonus",
        }),
      );
      expect(result.id).toBe("op-1");
    });
  });

  describe("reserveDomainFunds", () => {
    it("should call reserveForDomain and return reservation id", async () => {
      mockBalanceService.reserveForDomain.mockResolvedValue({
        reservationId: "res-1",
        balanceBefore: new Decimal("200"),
        balanceAfter: new Decimal("188"),
      });

      const result = await controller.reserveDomainFunds({
        teamId: "team-1",
        amount: "12",
        referenceId: "domain-op-1",
      });

      expect(result.reservationId).toBe("res-1");
      expect(result.balanceBefore).toBe("200");
      expect(result.balanceAfter).toBe("188");
    });
  });
});
