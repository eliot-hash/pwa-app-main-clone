import { Injectable, Logger } from "@nestjs/common";
import {
  BalanceOperationType,
  CryptoPaymentStatus,
  Prisma,
} from "../../../pwa-prisma/src";
import { RpcException } from "@nestjs/microservices";
import { status } from "@grpc/grpc-js";
import Decimal from "decimal.js";
import { WebhookPayload } from "../../../pwa-shared/src";
import { NowPaymentsService } from "./nowpayments.service";
import { CryptoPaymentRepository } from "./crypto-payment.repository";
import { BalanceService } from "../balance/balance.service";

export interface CreateCryptoPaymentInput {
  teamId: string;
  amount: Decimal;
  paymentMethod: "direct" | "invoice";
  initiatedByName?: string;
}

const NOW_PAYMENTS_STATUS_MAP: Record<string, CryptoPaymentStatus> = {
  waiting: CryptoPaymentStatus.waiting,
  confirming: CryptoPaymentStatus.confirming,
  confirmed: CryptoPaymentStatus.confirmed,
  sending: CryptoPaymentStatus.sending,
  finished: CryptoPaymentStatus.finished,
  partially_paid: CryptoPaymentStatus.partially_paid,
  failed: CryptoPaymentStatus.failed,
  expired: CryptoPaymentStatus.expired,
};

@Injectable()
export class CryptoPaymentService {
  private readonly logger = new Logger(CryptoPaymentService.name);

  constructor(
    private readonly nowPayments: NowPaymentsService,
    private readonly cryptoRepo: CryptoPaymentRepository,
    private readonly balanceService: BalanceService,
  ) {}

  createPayment = async (params: CreateCryptoPaymentInput) => {
    const amountNum = params.amount.toNumber();

    let providerResult: { providerPaymentId: string; invoiceUrl?: string; walletAddress?: string; qrCode?: string };

    if (params.paymentMethod === "invoice") {
      const invoice = await this.nowPayments.createInvoice({ amount: amountNum, teamId: params.teamId });
      providerResult = { providerPaymentId: invoice.providerPaymentId, invoiceUrl: invoice.invoiceUrl };
    } else {
      const result = await this.nowPayments.createPayment({ amount: amountNum, teamId: params.teamId });
      providerResult = { providerPaymentId: result.providerPaymentId, walletAddress: result.walletAddress, qrCode: result.qrCode };
    }

    let payment: Awaited<ReturnType<typeof this.cryptoRepo.createInTx>>;
    try {
      payment = await this.cryptoRepo.prismaClient().$transaction(async (tx) => {
        await this.cryptoRepo.expireWaitingByTeamIdInTx(tx, params.teamId);
        return this.cryptoRepo.createInTx(tx, {
          teamId: params.teamId,
          amount: params.amount,
          providerPaymentId: providerResult.providerPaymentId,
          invoiceUrl: providerResult.invoiceUrl,
          walletAddress: providerResult.walletAddress,
          initiatedByName: params.initiatedByName,
        });
      });
    } catch (e: any) {
      if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002') {
        throw new RpcException({ code: status.ALREADY_EXISTS, message: 'A payment is already pending for this team' });
      }
      throw e;
    }

    if (params.paymentMethod === "invoice") {
      return { paymentId: payment.id, invoiceUrl: providerResult.invoiceUrl, amount: params.amount.toString(), currency: "USDT", network: "TRC20", status: payment.status };
    }
    return { paymentId: payment.id, walletAddress: providerResult.walletAddress, qrCode: providerResult.qrCode, amount: params.amount.toString(), currency: "USDT", network: "TRC20", status: payment.status };
  };

  processWebhook = async (params: WebhookPayload) => {
    // For direct payments: payment_id matches providerPaymentId stored at creation
    // For invoice payments: payment_id is a NEW id (created when user selects crypto on the invoice page),
    //   invoice_id = original invoice ID stored in DB as providerPaymentId
    let payment = await this.cryptoRepo.findByProviderPaymentId(
      params.providerPaymentId,
    );

    if (!payment && params.invoiceId) {
      payment = await this.cryptoRepo.findByProviderPaymentId(params.invoiceId);
      if (payment) {
        // Update to real payment_id for future webhook lookups (e.g. confirming → finished)
        await this.cryptoRepo.update(payment.id, {
          providerPaymentId: params.providerPaymentId,
        });
        payment = { ...payment, providerPaymentId: params.providerPaymentId };
        this.logger.log(
          `Invoice payment matched via invoice_id=${params.invoiceId}, updated to payment_id=${params.providerPaymentId}`,
        );
      }
    }

    if (!payment) {
      this.logger.warn(
        `Webhook for unknown payment: payment_id=${params.providerPaymentId} invoice_id=${params.invoiceId ?? "n/a"}`,
      );
      return { processed: false };
    }

    try {
      const newStatus =
        NOW_PAYMENTS_STATUS_MAP[params.status] ?? CryptoPaymentStatus.failed;
      const updateData: { status: CryptoPaymentStatus; confirmedAt?: Date } = {
        status: newStatus,
      };

      if (newStatus === CryptoPaymentStatus.finished) {
        updateData.confirmedAt = new Date();
        const confirmed = payment;
        // Intent log before the financial transaction: if it throws (or the
        // process dies mid-transaction) we still have a trace of what was attempted.
        this.logger.log(
          `Crediting balance for finished payment=${confirmed.id} team=${confirmed.teamId} amount=${confirmed.amount.toString()}`,
        );
        await this.cryptoRepo.prismaClient().$transaction(
          async (tx) => {
            await this.cryptoRepo.updateWithTx(tx, confirmed.id, updateData);
            await this.balanceService.creditInTransaction(tx, {
              teamId: confirmed.teamId,
              amount: confirmed.amount,
              type: BalanceOperationType.crypto_topup,
              referenceType: "crypto_payment",
              referenceId: confirmed.id,
              initiatedByName: confirmed.initiatedByName ?? undefined,
            });
          },
          { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
        );
      } else {
        await this.cryptoRepo.update(payment.id, updateData);
      }
    } catch (err) {
      this.logger.error(
        `processWebhook failed for payment=${payment.id} providerPaymentId=${params.providerPaymentId}`,
        err,
      );
      throw new RpcException({
        code: status.INTERNAL,
        message: "Failed to process payment webhook",
      });
    }

    return { processed: true };
  };

  getPendingPayment = async (teamId: string) => {
    const payment = await this.cryptoRepo.findPendingByTeamId(teamId);
    if (!payment) return null;
    return {
      paymentId: payment.id,
      walletAddress: payment.walletAddress ?? undefined,
      invoiceUrl: payment.invoiceUrl ?? undefined,
      amount: payment.amount.toString(),
      currency: payment.currency,
      network: payment.network,
      status: String(payment.status),
    };
  };

  getPaymentStatus = async (paymentId: string) => {
    const payment = await this.cryptoRepo.findById(paymentId);
    if (!payment) {
      throw new RpcException({
        code: status.NOT_FOUND,
        message: "Payment not found",
      });
    }
    return {
      id: payment.id,
      status: String(payment.status),
      confirmations: payment.confirmations,
    };
  };
}
