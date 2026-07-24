import { Test } from "@nestjs/testing";
import { BillingGrpcController } from "./billing.grpc.controller";
import { BalanceService } from "../balance/balance.service";
import { CryptoPaymentService } from "../crypto/crypto-payment.service";
import { NowPaymentsService } from "../crypto/nowpayments.service";
import { OrganizationBalanceService } from "../organization-balance/organization-balance.service";
import { OrganizationCryptoPaymentService } from "../organization-crypto/organization-crypto-payment.service";
import Decimal from "decimal.js";
import { BalanceOperationType, OperationStatus } from "../../../pwa-prisma/src";

const mockBalanceService = {
  getTeamBalance: jest.fn(),
  getOrganizationBalance: jest.fn(),
  getOperationsHistory: jest.fn(),
  credit: jest.fn(),
  debit: jest.fn(),
  reserveForDomain: jest.fn(),
  confirmDomainCharge: jest.fn(),
  refundDomainCharge: jest.fn(),
};

const mockCryptoPaymentService = {
  createPayment: jest.fn(),
  processWebhook: jest.fn(),
  getPaymentStatus: jest.fn(),
};

const mockNowPaymentsService = {};

const mockOrganizationBalanceService = {
  reserveForDomain: jest.fn(),
  confirmDomainCharge: jest.fn(),
  refundDomainCharge: jest.fn(),
  credit: jest.fn(),
  debit: jest.fn(),
  getOrganizationBalance: jest.fn(),
  getOperationsHistory: jest.fn(),
};

const mockOrganizationCryptoPaymentService = {
  createPayment: jest.fn(),
  processWebhook: jest.fn(),
  getPaymentStatus: jest.fn(),
  getPendingPayment: jest.fn(),
};

describe("BillingGrpcController", () => {
  let controller: BillingGrpcController;

  beforeEach(async () => {
    jest.clearAllMocks();
    const module = await Test.createTestingModule({
      controllers: [BillingGrpcController],
      providers: [
        { provide: BalanceService, useValue: mockBalanceService },
        { provide: CryptoPaymentService, useValue: mockCryptoPaymentService },
        { provide: NowPaymentsService, useValue: mockNowPaymentsService },
        { provide: OrganizationBalanceService, useValue: mockOrganizationBalanceService },
        { provide: OrganizationCryptoPaymentService, useValue: mockOrganizationCryptoPaymentService },
      ],
    }).compile();

    controller = module.get(BillingGrpcController);
  });

  describe("getTeamBalance", () => {
    it("should return balance as string", async () => {
      mockBalanceService.getTeamBalance.mockResolvedValueOnce({
        teamId: "team-1",
        balance: new Decimal("123.456"),
        currency: "USD",
        updatedAt: new Date("2026-01-01T00:00:00.000Z"),
      });

      const result = await controller.getTeamBalance({ teamId: "team-1" });

      expect(result.balance).toBe("123.456");
      expect(result.currency).toBe("USD");
      expect(result.updatedAt).toBe("2026-01-01T00:00:00.000Z");
    });
  });

  describe("manualCredit", () => {
    it("should call balanceService.credit with correct params", async () => {
      const mockOp = {
        id: "op-1",
        type: BalanceOperationType.manual_credit,
        amount: new Decimal("50"),
        balanceBefore: new Decimal("100"),
        balanceAfter: new Decimal("150"),
        status: OperationStatus.completed,
        createdAt: new Date("2026-01-01T00:00:00.000Z"),
      };
      mockBalanceService.credit.mockResolvedValueOnce(mockOp);

      const result = await controller.manualCredit({
        teamId: "team-1",
        amount: "50",
        currency: "USD",
        reason: "bonus",
        createdById: "user-1",
      });

      expect(mockBalanceService.credit).toHaveBeenCalledWith(
        expect.objectContaining({ teamId: "team-1", amount: new Decimal("50") }),
      );
      expect(result.amount).toBe("50");
      expect(result.status).toBe(OperationStatus.completed);
    });
  });

  describe("reserveDomainFunds", () => {
    it("should return amounts as strings", async () => {
      mockBalanceService.reserveForDomain.mockResolvedValueOnce({
        reservationId: "res-1",
        balanceBefore: new Decimal("200"),
        balanceAfter: new Decimal("185"),
      });

      const result = await controller.reserveDomainFunds({
        teamId: "team-1",
        amount: "15",
        referenceId: "domain-1",
      });

      expect(result.balanceBefore).toBe("200");
      expect(result.balanceAfter).toBe("185");
    });
  });

  describe("createCryptoPayment", () => {
    it("should call cryptoPaymentService.createPayment and return result", async () => {
      mockCryptoPaymentService.createPayment.mockResolvedValueOnce({
        paymentId: "cp-1",
        walletAddress: "TXabc",
        qrCode: "qr-data",
        amount: "100",
        currency: "USDT",
        network: "TRC20",
        status: "waiting",
      });

      const result = await controller.createCryptoPayment({
        teamId: "team-1",
        amount: "100",
        paymentMethod: "direct",
      });

      expect(mockCryptoPaymentService.createPayment).toHaveBeenCalledWith(
        expect.objectContaining({
          teamId: "team-1",
          amount: new Decimal("100"),
          paymentMethod: "direct",
        }),
      );
      expect(result.paymentId).toBe("cp-1");
      expect(result.walletAddress).toBe("TXabc");
      expect(result.currency).toBe("USDT");
    });
  });

  describe("processPaymentWebhook", () => {
    it("should call cryptoPaymentService.processWebhook and return result", async () => {
      mockCryptoPaymentService.processWebhook.mockResolvedValueOnce({ processed: true });

      const result = await controller.processPaymentWebhook({
        providerPaymentId: "np-999",
        status: "finished",
        actuallyPaid: "99.5",
        orderId: "team-1",
      });

      expect(mockCryptoPaymentService.processWebhook).toHaveBeenCalledWith({
        providerPaymentId: "np-999",
        status: "finished",
        actuallyPaid: "99.5",
        orderId: "team-1",
      });
      expect(result.processed).toBe(true);
    });
  });

  describe("getPaymentStatus", () => {
    it("should return payment status and confirmations", async () => {
      mockCryptoPaymentService.getPaymentStatus.mockResolvedValueOnce({
        id: "pay-1",
        status: "waiting",
        confirmations: 2,
      });

      const result = await controller.getPaymentStatus({ paymentId: "pay-1" });

      expect(mockCryptoPaymentService.getPaymentStatus).toHaveBeenCalledWith("pay-1");
      expect(result).toEqual({ paymentId: "pay-1", status: "waiting", confirmations: 2 });
    });
  });
});
