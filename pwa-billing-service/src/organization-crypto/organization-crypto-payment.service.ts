import { Injectable, Logger } from "@nestjs/common";
import { RpcException } from "@nestjs/microservices";
import { status } from "@grpc/grpc-js";
import {
  BalanceOperationType,
  CryptoPaymentStatus,
  Prisma,
} from "../../../pwa-prisma/src";
import Decimal from "decimal.js";
import { WebhookPayload } from "../../../pwa-shared/src";
import { NowPaymentsService } from "../crypto/nowpayments.service";
import { OrganizationCryptoPaymentRepository } from "./organization-crypto-payment.repository";
import { OrganizationBalanceService } from "../organization-balance/organization-balance.service";

export interface CreateOrganizationCryptoPaymentInput {
  orgId: string;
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
export class OrganizationCryptoPaymentService {
  private readonly logger = new Logger(OrganizationCryptoPaymentService.name);

  constructor(
    private readonly nowPayments: NowPaymentsService,
    private readonly cryptoRepo: OrganizationCryptoPaymentRepository,
    private readonly balanceService: OrganizationBalanceService,
  ) {}

  createPayment = async (params: CreateOrganizationCryptoPaymentInput) => {
    const amountNum = params.amount.toNumber();

    let providerResult: { providerPaymentId: string; invoiceUrl?: string; walletAddress?: string; qrCode?: string };

    if (params.paymentMethod === "invoice") {
      const invoice = await this.nowPayments.createInvoice({ amount: amountNum, teamId: params.orgId });
      providerResult = { providerPaymentId: invoice.providerPaymentId, invoiceUrl: invoice.invoiceUrl };
    } else {
      const result = await this.nowPayments.createPayment({ amount: amountNum, teamId: params.orgId });
      providerResult = { providerPaymentId: result.providerPaymentId, walletAddress: result.walletAddress, qrCode: result.qrCode };
    }

    let payment: Awaited<ReturnType<typeof this.cryptoRepo.createInTx>>;
    try {
      payment = await this.cryptoRepo.prismaClient().$transaction(async (tx) => {
        await this.cryptoRepo.expireWaitingByOrganizationIdInTx(tx, params.orgId);
        return this.cryptoRepo.createInTx(tx, {
          orgId: params.orgId,
          amount: params.amount,
          providerPaymentId: providerResult.providerPaymentId,
          invoiceUrl: providerResult.invoiceUrl,
          walletAddress: providerResult.walletAddress,
          initiatedByName: params.initiatedByName,
        });
      });
    } catch (e: any) {
      if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002') {
        throw new RpcException({ code: status.ALREADY_EXISTS, message: 'A payment is already pending for this organization' });
      }
      throw e;
    }

    if (params.paymentMethod === "invoice") {
      return { paymentId: payment.id, invoiceUrl: providerResult.invoiceUrl, amount: params.amount.toString(), currency: "USDT", network: "TRC20", status: payment.status };
    }
    return { paymentId: payment.id, walletAddress: providerResult.walletAddress, qrCode: providerResult.qrCode, amount: params.amount.toString(), currency: "USDT", network: "TRC20", status: payment.status };
  };

  processWebhook = async (params: WebhookPayload) => {
    let payment = await this.cryptoRepo.findByProviderPaymentId(
      params.providerPaymentId,
    );

    if (!payment && params.invoiceId) {
      payment = await this.cryptoRepo.findByProviderPaymentId(params.invoiceId);
      if (payment) {
        await this.cryptoRepo.update(payment.id, {
          providerPaymentId: params.providerPaymentId,
        });
        payment = { ...payment, providerPaymentId: params.providerPaymentId };
        this.logger.log(
          `Organization invoice payment matched via invoice_id=${params.invoiceId}, updated to payment_id=${params.providerPaymentId}`,
        );
      }
    }

    if (!payment) return { processed: false };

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
          `Crediting balance for finished organization payment=${confirmed.id} organization=${confirmed.orgId} amount=${confirmed.amount.toString()}`,
        );
        await this.cryptoRepo.prismaClient().$transaction(
          async (tx) => {
            await this.cryptoRepo.updateWithTx(tx, confirmed.id, updateData);
            await this.balanceService.creditInTransaction(tx, {
              orgId: confirmed.orgId,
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
        `processWebhook failed for organization payment=${payment.id}`,
        err,
      );
      throw new RpcException({
        code: status.INTERNAL,
        message: "Failed to process organization payment webhook",
      });
    }

    return { processed: true };
  };

  getPendingPayment = async (orgId: string) => {
    const payment = await this.cryptoRepo.findPendingByOrganizationId(orgId);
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
