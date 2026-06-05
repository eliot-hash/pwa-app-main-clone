import { Test } from "@nestjs/testing";
import { CryptoPaymentService } from "./crypto-payment.service";
import { NowPaymentsService } from "./nowpayments.service";
import { CryptoPaymentRepository } from "./crypto-payment.repository";
import { BalanceService } from "../balance/balance.service";
import Decimal from "decimal.js";
import { CryptoPaymentStatus } from "../../../pwa-prisma/src";

const mockNowPayments = {
  createPayment: jest.fn(),
  createInvoice: jest.fn(),
};

const mockTx = {};
const mockCryptoRepo = {
  create: jest.fn(),
  createInTx: jest.fn(),
  update: jest.fn(),
  updateWithTx: jest.fn(),
  findByProviderPaymentId: jest.fn(),
  expireWaitingByTeamId: jest.fn(),
  expireWaitingByTeamIdInTx: jest.fn(),
  findPendingByTeamId: jest.fn(),
  findById: jest.fn(),
  prismaClient: jest.fn(() => ({
    $transaction: jest.fn(async (cb: (tx: unknown) => unknown) => cb(mockTx)),
  })),
};

const mockBalanceService = {
  credit: jest.fn(),
  creditInTransaction: jest.fn(),
};

describe("CryptoPaymentService", () => {
  let service: CryptoPaymentService;

  beforeEach(async () => {
    jest.clearAllMocks();
    const module = await Test.createTestingModule({
      providers: [
        CryptoPaymentService,
        { provide: NowPaymentsService, useValue: mockNowPayments },
        { provide: CryptoPaymentRepository, useValue: mockCryptoRepo },
        { provide: BalanceService, useValue: mockBalanceService },
      ],
    }).compile();

    service = module.get(CryptoPaymentService);
  });

  describe("createPayment — crypto method", () => {
    it("should create NOWPayments payment and store CryptoPayment record", async () => {
      mockNowPayments.createPayment.mockResolvedValueOnce({
        providerPaymentId: "np-999",
        walletAddress: "TXabc",
        payAmount: 100,
        qrCode: "qr-data",
      });
      mockCryptoRepo.createInTx.mockResolvedValueOnce({
        id: "cp-1",
        teamId: "team-1",
        status: CryptoPaymentStatus.waiting,
      });

      const result = await service.createPayment({
        teamId: "team-1",
        amount: new Decimal("100"),
        paymentMethod: "direct",
      });

      expect(mockNowPayments.createPayment).toHaveBeenCalledWith({ amount: 100, teamId: "team-1" });
      expect(mockCryptoRepo.expireWaitingByTeamIdInTx).toHaveBeenCalledWith(mockTx, "team-1");
      expect(mockCryptoRepo.createInTx).toHaveBeenCalledWith(
        mockTx,
        expect.objectContaining({
          teamId: "team-1",
          amount: new Decimal("100"),
          providerPaymentId: "np-999",
          walletAddress: "TXabc",
        }),
      );
      expect(result.paymentId).toBe("cp-1");
      expect(result.walletAddress).toBe("TXabc");
      expect(result.qrCode).toBe("qr-data");
      expect(result.currency).toBe("USDT");
      expect(result.network).toBe("TRC20");
    });
  });

  describe("createPayment — fiat method", () => {
    it("should create NOWPayments invoice and return invoiceUrl", async () => {
      mockNowPayments.createInvoice.mockResolvedValueOnce({
        providerPaymentId: "inv-777",
        invoiceUrl: "https://nowpayments.io/pay/inv-777",
      });
      mockCryptoRepo.createInTx.mockResolvedValueOnce({
        id: "cp-2",
        teamId: "team-2",
        status: CryptoPaymentStatus.waiting,
      });

      const result = await service.createPayment({
        teamId: "team-2",
        amount: new Decimal("200"),
        paymentMethod: "invoice",
      });

      expect(mockNowPayments.createInvoice).toHaveBeenCalledWith({ amount: 200, teamId: "team-2" });
      expect(result.invoiceUrl).toBe("https://nowpayments.io/pay/inv-777");
      expect(result.walletAddress).toBeUndefined();
    });
  });

  describe("processWebhook", () => {
    it("should credit balance when status is finished", async () => {
      mockCryptoRepo.findByProviderPaymentId.mockResolvedValueOnce({
        id: "cp-1",
        teamId: "team-1",
        status: CryptoPaymentStatus.confirming,
        amount: new Decimal("99.5"),
        initiatedByName: null,
      });
      mockCryptoRepo.updateWithTx.mockResolvedValueOnce({});
      mockBalanceService.creditInTransaction.mockResolvedValueOnce({ id: "op-1" });

      const result = await service.processWebhook({
        providerPaymentId: "np-999",
        status: "finished",
        actuallyPaid: "99.5",
        orderId: "team-1",
      });

      // Atomic: status update + credit happen in a single transaction
      expect(mockCryptoRepo.updateWithTx).toHaveBeenCalledWith(
        expect.anything(),
        "cp-1",
        expect.objectContaining({
          status: CryptoPaymentStatus.finished,
          confirmedAt: expect.any(Date),
        }),
      );
      expect(mockBalanceService.creditInTransaction).toHaveBeenCalledWith(
        expect.anything(),
        expect.objectContaining({
          teamId: "team-1",
          amount: new Decimal("99.5"),
          referenceType: "crypto_payment",
          referenceId: "cp-1",
        }),
      );
      expect(result.processed).toBe(true);
    });

    it("should update status but NOT credit balance for non-finished status", async () => {
      mockCryptoRepo.findByProviderPaymentId.mockResolvedValueOnce({
        id: "cp-2",
        teamId: "team-1",
        status: CryptoPaymentStatus.waiting,
      });
      mockCryptoRepo.update.mockResolvedValueOnce({});

      const result = await service.processWebhook({
        providerPaymentId: "np-888",
        status: "confirming",
        actuallyPaid: "0",
        orderId: "team-1",
      });

      expect(mockCryptoRepo.update).toHaveBeenCalledWith(
        "cp-2",
        expect.objectContaining({ status: CryptoPaymentStatus.confirming }),
      );
      expect(mockBalanceService.credit).not.toHaveBeenCalled();
      expect(result.processed).toBe(true);
    });

    it("should return processed=false for unknown providerPaymentId", async () => {
      mockCryptoRepo.findByProviderPaymentId.mockResolvedValueOnce(null);

      const result = await service.processWebhook({
        providerPaymentId: "unknown",
        status: "finished",
        actuallyPaid: "100",
        orderId: "team-1",
      });

      expect(result.processed).toBe(false);
      expect(mockBalanceService.credit).not.toHaveBeenCalled();
    });

    it("should NOT credit balance for partially_paid status", async () => {
      mockCryptoRepo.findByProviderPaymentId.mockResolvedValueOnce({
        id: "cp-3",
        teamId: "team-1",
        status: CryptoPaymentStatus.waiting,
      });
      mockCryptoRepo.update.mockResolvedValueOnce({});

      const result = await service.processWebhook({
        providerPaymentId: "np-777",
        status: "partially_paid",
        actuallyPaid: "50",
        orderId: "team-1",
      });

      expect(mockCryptoRepo.update).toHaveBeenCalledWith(
        "cp-3",
        expect.objectContaining({ status: CryptoPaymentStatus.partially_paid }),
      );
      expect(mockBalanceService.credit).not.toHaveBeenCalled();
      expect(result.processed).toBe(true);
    });
  });
});
