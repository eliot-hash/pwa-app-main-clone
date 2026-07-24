import { Test, TestingModule } from "@nestjs/testing";
import { BalanceService } from "./balance.service";
import { BalanceRepository } from "./balance.repository";
import { AuditService } from "../audit/audit.service";
import { BalanceOperationType, OperationStatus } from "../../../pwa-prisma/src";
import Decimal from "decimal.js";

const mockTx = {};

const mockRepo = {
  getOrCreateTeamBalance: jest.fn(),
  updateTeamBalance: jest.fn(),
  createOperation: jest.fn(),
  findOperationByReference: jest.fn(),
  findOperationById: jest.fn(),
  updateOperationStatus: jest.fn(),
  getTeamBalance: jest.fn(),
  getOrganizationTeamBalances: jest.fn(),
  findOperations: jest.fn(),
  prismaClient: jest.fn().mockReturnValue({
    $transaction: jest.fn((fn) => fn(mockTx)),
  }),
};

const mockAudit = { log: jest.fn() };

describe("BalanceService", () => {
  let service: BalanceService;

  beforeEach(async () => {
    jest.clearAllMocks();
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        BalanceService,
        { provide: BalanceRepository, useValue: mockRepo },
        { provide: AuditService, useValue: mockAudit },
      ],
    }).compile();
    service = module.get(BalanceService);
  });

  describe("credit", () => {
    it("should create operation and update balance atomically", async () => {
      const currentBalance = new Decimal("100.00");
      mockRepo.getOrCreateTeamBalance.mockResolvedValue({
        teamId: "team-1",
        balance: currentBalance,
      });
      mockRepo.createOperation.mockResolvedValue({
        id: "op-1",
        type: BalanceOperationType.manual_credit,
        amount: new Decimal("50.00"),
        balanceBefore: currentBalance,
        balanceAfter: new Decimal("150.00"),
        status: OperationStatus.completed,
        createdAt: new Date(),
      });
      mockRepo.updateTeamBalance.mockResolvedValue({});

      const result = await service.credit({
        teamId: "team-1",
        amount: new Decimal("50.00"),
        type: BalanceOperationType.manual_credit,
        createdById: "admin-1",
        reason: "Test credit",
      });

      expect(mockRepo.getOrCreateTeamBalance).toHaveBeenCalledWith(
        mockTx,
        "team-1",
      );
      expect(mockRepo.createOperation).toHaveBeenCalledWith(
        mockTx,
        expect.objectContaining({
          teamId: "team-1",
          amount: new Decimal("50.00"),
          balanceBefore: new Decimal("100.00"),
          balanceAfter: new Decimal("150.00"),
          type: BalanceOperationType.manual_credit,
        }),
      );
      expect(mockRepo.updateTeamBalance).toHaveBeenCalledWith(
        mockTx,
        "team-1",
        new Decimal("150.00"),
      );
      expect(result.balanceAfter.toString()).toBe("150");
      expect(mockAudit.log).toHaveBeenCalledWith(
        expect.objectContaining({
          teamId: "team-1",
          action: `balance.manual_credit`,
          entityType: "BalanceOperation",
        }),
      );
    });
  });

  describe("debit", () => {
    it("should allow negative balance for install_charge", async () => {
      mockRepo.getOrCreateTeamBalance.mockResolvedValue({
        teamId: "team-1",
        balance: new Decimal("0.01"),
      });
      mockRepo.createOperation.mockResolvedValue({
        id: "op-2",
        type: BalanceOperationType.install_charge,
        amount: new Decimal("-0.02"),
        balanceBefore: new Decimal("0.01"),
        balanceAfter: new Decimal("-0.01"),
        status: OperationStatus.completed,
        createdAt: new Date(),
      });
      mockRepo.updateTeamBalance.mockResolvedValue({});

      const result = await service.debit({
        teamId: "team-1",
        amount: new Decimal("0.02"),
        type: BalanceOperationType.install_charge,
        allowNegative: true,
      });

      expect(result.balanceAfter.toString()).toBe("-0.01");
      expect(mockRepo.createOperation).toHaveBeenCalledWith(
        mockTx,
        expect.objectContaining({
          amount: new Decimal("-0.02"),
        }),
      );
    });

    it("should throw when balance insufficient for domain_purchase", async () => {
      mockRepo.getOrCreateTeamBalance.mockResolvedValue({
        teamId: "team-1",
        balance: new Decimal("5.00"),
      });

      await expect(
        service.debit({
          teamId: "team-1",
          amount: new Decimal("12.00"),
          type: BalanceOperationType.domain_purchase,
          allowNegative: false,
        }),
      ).rejects.toThrow("Insufficient balance");
    });
  });

  describe("idempotency", () => {
    it("should return existing operation if reference already charged", async () => {
      const existingOp = {
        id: "op-existing",
        type: BalanceOperationType.install_charge,
        amount: new Decimal("-0.02"),
        balanceBefore: new Decimal("1.00"),
        balanceAfter: new Decimal("0.98"),
        status: OperationStatus.completed,
        createdAt: new Date(),
      };
      mockRepo.findOperationByReference.mockResolvedValue(existingOp);

      const result = await service.debit({
        teamId: "team-1",
        amount: new Decimal("0.02"),
        type: BalanceOperationType.install_charge,
        allowNegative: true,
        referenceType: "install",
        referenceId: "lead-log-id-123",
      });

      expect(result).toEqual(existingOp);
      expect(mockRepo.getOrCreateTeamBalance).not.toHaveBeenCalled();
    });
  });

  describe("getTeamBalance", () => {
    it("should return zero balance when team has no balance record", async () => {
      mockRepo.getTeamBalance.mockResolvedValue(null);

      const result = await service.getTeamBalance("team-new");

      expect(result.balance.toString()).toBe("0");
      expect(result.currency).toBe("USD");
    });
  });
});
