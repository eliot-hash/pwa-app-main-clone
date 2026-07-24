import { Test, TestingModule } from "@nestjs/testing";
import { OrganizationBalanceService } from "./organization-balance.service";
import { OrganizationBalanceRepository } from "./organization-balance.repository";
import { AuditService } from "../audit/audit.service";
import { BalanceOperationType, OperationStatus } from "../../../pwa-prisma/src";
import Decimal from "decimal.js";

const mockTx = {};

const mockRepo = {
  getOrCreateOrganizationBalance: jest.fn(),
  updateOrganizationBalance: jest.fn(),
  createOperation: jest.fn(),
  findOperationByReference: jest.fn(),
  findOperationByReferenceInTx: jest.fn(),
  findOperationById: jest.fn(),
  updateOperationStatus: jest.fn(),
  updateOperationStatusIf: jest.fn(),
  getOrganizationBalance: jest.fn(),
  findOperations: jest.fn(),
  findExpiredReservations: jest.fn(),
  prismaClient: jest.fn().mockReturnValue({
    $transaction: jest.fn((fn) => fn(mockTx)),
  }),
};

const mockAudit = { log: jest.fn() };

describe("OrganizationBalanceService", () => {
  let service: OrganizationBalanceService;

  beforeEach(async () => {
    jest.clearAllMocks();
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        OrganizationBalanceService,
        { provide: OrganizationBalanceRepository, useValue: mockRepo },
        { provide: AuditService, useValue: mockAudit },
      ],
    }).compile();
    service = module.get(OrganizationBalanceService);
  });

  describe("credit", () => {
    it("should credit organization balance and create operation", async () => {
      mockRepo.findOperationByReference.mockResolvedValue(null);
      mockRepo.getOrCreateOrganizationBalance.mockResolvedValue({
        orgId: "camp-1",
        balance: new Decimal("100.00"),
      });
      mockRepo.createOperation.mockResolvedValue({
        id: "op-1",
        type: BalanceOperationType.manual_credit,
        amount: new Decimal("50.00"),
        balanceBefore: new Decimal("100.00"),
        balanceAfter: new Decimal("150.00"),
        status: OperationStatus.completed,
        createdAt: new Date(),
      });
      mockRepo.updateOrganizationBalance.mockResolvedValue({});

      const result = await service.credit({
        orgId: "camp-1",
        amount: new Decimal("50.00"),
        type: BalanceOperationType.manual_credit,
        createdById: "admin-1",
        reason: "Top-up",
      });

      expect(mockRepo.getOrCreateOrganizationBalance).toHaveBeenCalledWith(mockTx, "camp-1");
      expect(mockRepo.updateOrganizationBalance).toHaveBeenCalledWith(
        mockTx,
        "camp-1",
        new Decimal("150.00"),
      );
      expect(result.balanceAfter.toString()).toBe("150");
    });
  });

  describe("reserveForDomain", () => {
    it("should throw Insufficient balance when balance < amount", async () => {
      mockRepo.findOperationByReferenceInTx.mockResolvedValue(null);
      mockRepo.getOrCreateOrganizationBalance.mockResolvedValue({
        orgId: "camp-1",
        balance: new Decimal("5.00"),
      });

      await expect(
        service.reserveForDomain("camp-1", new Decimal("12.00"), "domain-id-1"),
      ).rejects.toThrow("Insufficient balance");
    });

    it("should reserve funds and return reservationId", async () => {
      mockRepo.findOperationByReferenceInTx.mockResolvedValue(null);
      mockRepo.getOrCreateOrganizationBalance.mockResolvedValue({
        orgId: "camp-1",
        balance: new Decimal("100.00"),
      });
      mockRepo.createOperation.mockResolvedValue({
        id: "op-reserve",
        type: BalanceOperationType.domain_purchase,
        amount: new Decimal("-12.00"),
        balanceBefore: new Decimal("100.00"),
        balanceAfter: new Decimal("88.00"),
        status: OperationStatus.pending,
        createdAt: new Date(),
      });
      mockRepo.updateOrganizationBalance.mockResolvedValue({});

      const result = await service.reserveForDomain("camp-1", new Decimal("12.00"), "domain-id-1");

      expect(result.reservationId).toBe("op-reserve");
      expect(result.balanceBefore.toString()).toBe("100");
      expect(result.balanceAfter.toString()).toBe("88");
    });
  });

  describe("idempotency", () => {
    it("should return existing operation if reference already exists", async () => {
      const existing = {
        id: "op-existing",
        type: BalanceOperationType.crypto_topup,
        amount: new Decimal("50.00"),
        balanceBefore: new Decimal("0"),
        balanceAfter: new Decimal("50.00"),
        status: OperationStatus.completed,
        createdAt: new Date(),
      };
      mockRepo.findOperationByReference.mockResolvedValue(existing);

      const result = await service.credit({
        orgId: "camp-1",
        amount: new Decimal("50.00"),
        type: BalanceOperationType.crypto_topup,
        referenceType: "crypto_payment",
        referenceId: "pay-123",
      });

      expect(result).toEqual(existing);
      expect(mockRepo.getOrCreateOrganizationBalance).not.toHaveBeenCalled();
    });
  });

  describe("getOrganizationBalance", () => {
    it("should return zero balance when no record exists", async () => {
      mockRepo.getOrganizationBalance.mockResolvedValue(null);

      const result = await service.getOrganizationBalance("camp-new");

      expect(result.balance.toString()).toBe("0");
      expect(result.currency).toBe("USD");
    });
  });
});
