import { Injectable } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";

export interface CreatePaymentResult {
  providerPaymentId: string;
  walletAddress: string;
  payAmount: number;
  qrCode?: string;
}

export interface CreateInvoiceResult {
  providerPaymentId: string;
  invoiceUrl: string;
}

@Injectable()
export class NowPaymentsService {
  private readonly baseUrl: string;
  private readonly apiKey: string;
  private readonly ipnCallbackUrl: string | undefined;
  constructor(private readonly config: ConfigService) {
    const sandbox = config.get<string>("NOWPAYMENTS_SANDBOX") === "true";
    this.baseUrl = sandbox
      ? "https://api-sandbox.nowpayments.io/v1"
      : "https://api.nowpayments.io/v1";
    this.apiKey = config.getOrThrow<string>("NOWPAYMENTS_API_KEY");
    this.ipnCallbackUrl = config.get<string>("NOWPAYMENTS_IPN_CALLBACK_URL");
  }

  createPayment = async (params: {
    amount: number;
    teamId: string;
  }): Promise<CreatePaymentResult> => {
    const response = await fetch(`${this.baseUrl}/payment`, {
      method: "POST",
      headers: {
        "x-api-key": this.apiKey,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        price_amount: params.amount,
        price_currency: "usd",
        pay_currency: "usdttrc20",
        order_id: params.teamId,
        is_fixed_rate: true,
        is_fee_paid_by_user: true,
        ...(this.ipnCallbackUrl
          ? { ipn_callback_url: this.ipnCallbackUrl }
          : {}),
      }),
    });

    if (!response.ok) {
      const error = await response.text();
      throw new Error(
        `NOWPayments createPayment failed: ${response.status} ${error}`,
      );
    }

    const data = (await response.json()) as {
      payment_id: string;
      pay_address: string;
      pay_amount: number;
      qr_code?: string;
    };
    return {
      providerPaymentId: String(data.payment_id),
      walletAddress: data.pay_address,
      payAmount: data.pay_amount,
      qrCode: data.qr_code,
    };
  };

  createInvoice = async (params: {
    amount: number;
    teamId: string;
  }): Promise<CreateInvoiceResult> => {
    const response = await fetch(`${this.baseUrl}/invoice`, {
      method: "POST",
      headers: {
        "x-api-key": this.apiKey,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        price_amount: params.amount,
        price_currency: "usd",
        pay_currency: "usdttrc20",
        order_id: params.teamId,
        is_fixed_rate: false,
        is_fee_paid_by_user: true,
        ...(this.ipnCallbackUrl
          ? { ipn_callback_url: this.ipnCallbackUrl }
          : {}),
      }),
    });

    if (!response.ok) {
      const error = await response.text();
      throw new Error(
        `NOWPayments createInvoice failed: ${response.status} ${error}`,
      );
    }

    const data = (await response.json()) as {
      id: string;
      invoice_url: string;
    };
    return {
      providerPaymentId: String(data.id),
      invoiceUrl: data.invoice_url,
    };
  };

  getEstimate = async (params: {
    amount: number;
    currency: string;
  }): Promise<{ estimatedAmount: string; currency: string }> => {
    const url = `${this.baseUrl}/estimate?amount=${params.amount}&currency_from=usd&currency_to=${params.currency}`;
    const response = await fetch(url, {
      headers: { "x-api-key": this.apiKey },
    });

    if (!response.ok) {
      const error = await response.text();
      throw new Error(
        `NOWPayments getEstimate failed: ${response.status} ${error}`,
      );
    }

    const data = (await response.json()) as {
      estimated_amount: number;
      currency_to: string;
    };
    return {
      estimatedAmount: String(data.estimated_amount),
      currency: data.currency_to.toUpperCase(),
    };
  };
}
