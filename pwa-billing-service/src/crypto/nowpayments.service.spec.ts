import { Test } from "@nestjs/testing";
import { ConfigService } from "@nestjs/config";
import { NowPaymentsService } from "./nowpayments.service";

const mockFetch = jest.fn();
global.fetch = mockFetch;

describe("NowPaymentsService", () => {
  let service: NowPaymentsService;

  beforeEach(async () => {
    const module = await Test.createTestingModule({
      providers: [
        NowPaymentsService,
        {
          provide: ConfigService,
          useValue: {
            get: () => undefined,
            getOrThrow: (key: string) => {
              if (key === "NOWPAYMENTS_BASE_URL")
                return "https://api-sandbox.nowpayments.io/v1";
              if (key === "NOWPAYMENTS_API_KEY") return "test-api-key";
              throw new Error(`Config key ${key} not found`);
            },
          },
        },
      ],
    }).compile();

    service = module.get(NowPaymentsService);
    mockFetch.mockClear();
  });

  describe("createPayment", () => {
    it("should call NOWPayments API and return payment details", async () => {
      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          payment_id: "np-123",
          pay_address: "TXxxxx",
          pay_amount: 100.5,
          qr_code: "data:image/png;base64,...",
        }),
      } as Response);

      const result = await service.createPayment({
        amount: 100,
        teamId: "team-1",
      });

      expect(mockFetch).toHaveBeenCalledWith(
        "https://api-sandbox.nowpayments.io/v1/payment",
        expect.objectContaining({
          method: "POST",
          headers: expect.objectContaining({ "x-api-key": "test-api-key" }),
          body: expect.stringContaining('"price_amount":100'),
        }),
      );
      expect(result.providerPaymentId).toBe("np-123");
      expect(result.walletAddress).toBe("TXxxxx");
      expect(result.payAmount).toBe(100.5);
      expect(result.qrCode).toBe("data:image/png;base64,...");
    });

    it("should throw on non-ok response", async () => {
      mockFetch.mockResolvedValueOnce({
        ok: false,
        status: 401,
        text: async () => "Unauthorized",
      } as Response);

      await expect(
        service.createPayment({ amount: 50, teamId: "team-1" }),
      ).rejects.toThrow("NOWPayments createPayment failed: 401");
    });
  });

  describe("createInvoice", () => {
    it("should call NOWPayments invoice API and return invoice details", async () => {
      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          id: "inv-456",
          invoice_url: "https://nowpayments.io/payment/?iid=inv-456",
        }),
      } as Response);

      const result = await service.createInvoice({
        amount: 200,
        teamId: "team-2",
      });

      expect(mockFetch).toHaveBeenCalledWith(
        "https://api-sandbox.nowpayments.io/v1/invoice",
        expect.objectContaining({ method: "POST" }),
      );
      expect(result.providerPaymentId).toBe("inv-456");
      expect(result.invoiceUrl).toBe(
        "https://nowpayments.io/payment/?iid=inv-456",
      );
    });
  });
});
