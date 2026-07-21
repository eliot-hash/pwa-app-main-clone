import {
  Body,
  Controller,
  ForbiddenException,
  Logger,
  Post,
  Req,
} from "@nestjs/common";
import { ApiOperation, ApiTags, ApiBody } from "@nestjs/swagger";
import { createHmac } from "crypto";
import { BillingGrpcClient } from "./billing.grpc.client";

@ApiTags("Billing Webhook")
@Controller("billing/webhook")
export class BillingWebhookController {
  private readonly logger = new Logger(BillingWebhookController.name);
  private readonly ipnSecret: string;

  constructor(private readonly billing: BillingGrpcClient) {
    this.ipnSecret = process.env.NOWPAYMENTS_IPN_SECRET ?? "";
    if (!this.ipnSecret) {
      this.logger.warn(
        "NOWPAYMENTS_IPN_SECRET is not set — webhook verification disabled",
      );
    }
  }

  @Post("nowpayments")
  @ApiOperation({
    summary: "NOWPayments IPN webhook (public, HMAC-SHA512 verified)",
  })
  @ApiBody({
    schema: { type: "object", description: "Raw NOWPayments IPN payload" },
  })
  async handleNowPaymentsWebhook(
    @Body() body: Record<string, any>,
    @Req() req: any,
  ) {
    this.verifyHmac(
      body,
      req.headers["x-nowpayments-sig"] as string | undefined,
    );

    const { payment_id, payment_status, actually_paid, order_id, invoice_id } =
      body;

    this.logger.log(
      `[Webhook] NOWPayments payment_id=${payment_id} invoice_id=${invoice_id ?? "n/a"} status=${payment_status}`,
    );

    return this.billing.processPaymentWebhook({
      providerPaymentId: String(payment_id ?? ""),
      invoiceId: invoice_id ? String(invoice_id) : undefined,
      status: String(payment_status ?? ""),
      actuallyPaid: String(actually_paid ?? "0"),
      orderId: String(order_id ?? ""),
    });
  }

  private verifyHmac(
    body: Record<string, any>,
    signature: string | undefined,
  ): void {
    if (!this.ipnSecret) return; // dev: skip if secret not configured

    if (!signature) {
      throw new ForbiddenException("Missing x-nowpayments-sig header");
    }

    // NOWPayments: HMAC-SHA512 of JSON body sorted alphabetically by keys
    const sorted = Object.fromEntries(
      Object.keys(body)
        .sort()
        .map((k) => [k, body[k]]),
    );
    const expected = createHmac("sha512", this.ipnSecret)
      .update(JSON.stringify(sorted))
      .digest("hex");

    if (signature !== expected) {
      this.logger.warn(
        `[Webhook] Invalid HMAC signature. received=${signature?.slice(0, 16)}...`,
      );
      throw new ForbiddenException("Invalid webhook signature");
    }
  }
}
