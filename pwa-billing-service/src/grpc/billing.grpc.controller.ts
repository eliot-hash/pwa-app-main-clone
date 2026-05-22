import { Controller } from "@nestjs/common";
import { GrpcMethod } from "@nestjs/microservices";
import { BalanceService } from "../balance/balance.service";
import { CryptoPaymentService } from "../crypto/crypto-payment.service";
import { NowPaymentsService } from "../crypto/nowpayments.service";
import { CampaignBalanceService } from "../campaign-balance/campaign-balance.service";
import { CampaignCryptoPaymentService } from "../campaign-crypto/campaign-crypto-payment.service";
import { BalanceOperationType } from "../../../pwa-prisma/src";
import Decimal from "decimal.js";

@Controller()
export class BillingGrpcController {
  constructor(
    private readonly balanceService: BalanceService,
    private readonly cryptoPaymentService: CryptoPaymentService,
    private readonly nowPayments: NowPaymentsService,
    private readonly campaignBalanceService: CampaignBalanceService,
    private readonly campaignCryptoPaymentService: CampaignCryptoPaymentService,
  ) {}

  @GrpcMethod("BillingService", "GetTeamBalance")
  async getTeamBalance(data: { teamId: string }) {
    const result = await this.balanceService.getTeamBalance(data.teamId);
    return {
      teamId: result.teamId,
      balance: result.balance.toString(),
      currency: result.currency,
      updatedAt: result.updatedAt.toISOString(),
    };
  }

  @GrpcMethod("BillingService", "GetCampaignBalance")
  async getCampaignBalance(data: { campaignId: string }) {
    const result = await this.balanceService.getCampaignBalance(
      data.campaignId,
    );
    return {
      campaignId: result.campaignId,
      totalBalance: result.totalBalance.toString(),
      currency: result.currency,
      teams: result.teams.map((t) => ({
        teamId: t.teamId,
        teamName: t.teamName,
        balance: t.balance.toString(),
      })),
    };
  }

  @GrpcMethod("BillingService", "GetOperationsHistory")
  async getOperationsHistory(data: {
    teamId: string;
    pagination?: { limit?: number; offset?: number };
    type?: string;
    dateFrom?: string;
    dateTo?: string;
  }) {
    const result = await this.balanceService.getOperationsHistory({
      teamId: data.teamId,
      type: data.type as BalanceOperationType | undefined,
      dateFrom: data.dateFrom ? new Date(data.dateFrom) : undefined,
      dateTo: data.dateTo ? new Date(data.dateTo) : undefined,
      skip: data.pagination?.offset ?? 0,
      take: data.pagination?.limit ?? 20,
    });

    return {
      total: result.total,
      items: result.items.map((op) => ({
        id: op.id,
        type: op.type,
        amount: op.amount.toString(),
        currency: op.currency,
        balanceBefore: op.balanceBefore.toString(),
        balanceAfter: op.balanceAfter.toString(),
        status: op.status,
        createdAt: op.createdAt.toISOString(),
        referenceType: op.referenceType ?? undefined,
        referenceId: op.referenceId ?? undefined,
        reason: op.reason ?? undefined,
        comment: op.comment ?? undefined,
        createdById: op.createdById ?? undefined,
        createdByName: op.createdByName ?? undefined,
        initiatedByName: op.initiatedByName ?? undefined,
      })),
    };
  }

  @GrpcMethod("BillingService", "ManualCredit")
  async manualCredit(data: {
    teamId: string;
    amount: string;
    currency: string;
    reason: string;
    comment?: string;
    createdById: string;
    createdByName?: string;
  }) {
    const op = await this.balanceService.credit({
      teamId: data.teamId,
      amount: new Decimal(data.amount),
      type: BalanceOperationType.manual_credit,
      createdById: data.createdById,
      createdByName: data.createdByName,
      reason: data.reason,
      comment: data.comment,
    });
    return this.mapOperationResponse(op);
  }

  @GrpcMethod("BillingService", "ManualDebit")
  async manualDebit(data: {
    teamId: string;
    amount: string;
    currency: string;
    reason: string;
    comment?: string;
    createdById: string;
    createdByName?: string;
  }) {
    const op = await this.balanceService.debit({
      teamId: data.teamId,
      amount: new Decimal(data.amount),
      type: BalanceOperationType.manual_debit,
      allowNegative: true,
      createdById: data.createdById,
      createdByName: data.createdByName,
      reason: data.reason,
      comment: data.comment,
    });
    return this.mapOperationResponse(op);
  }

  @GrpcMethod("BillingService", "ReserveDomainFunds")
  async reserveDomainFunds(data: {
    teamId: string;
    amount: string;
    referenceId: string;
  }) {
    const result = await this.balanceService.reserveForDomain(
      data.teamId,
      new Decimal(data.amount),
      data.referenceId,
    );
    return {
      reservationId: result.reservationId,
      balanceBefore: result.balanceBefore.toString(),
      balanceAfter: result.balanceAfter.toString(),
    };
  }

  @GrpcMethod("BillingService", "ConfirmDomainCharge")
  async confirmDomainCharge(data: { reservationId: string }) {
    const op = await this.balanceService.confirmDomainCharge(
      data.reservationId,
    );
    return this.mapOperationResponse(op);
  }

  @GrpcMethod("BillingService", "RefundDomainCharge")
  async refundDomainCharge(data: { reservationId: string }) {
    const op = await this.balanceService.refundDomainCharge(data.reservationId);
    return this.mapOperationResponse(op);
  }

  @GrpcMethod("BillingService", "CreateCryptoPayment")
  async createCryptoPayment(data: {
    teamId: string;
    amount: string;
    paymentMethod: string;
    createdByName?: string;
  }) {
    const result = await this.cryptoPaymentService.createPayment({
      teamId: data.teamId,
      amount: new Decimal(data.amount),
      paymentMethod: data.paymentMethod as "direct" | "invoice",
      initiatedByName: data.createdByName,
    });
    return {
      paymentId: result.paymentId,
      walletAddress: result.walletAddress ?? undefined,
      invoiceUrl: result.invoiceUrl ?? undefined,
      qrCode: result.qrCode ?? undefined,
      amount: result.amount,
      currency: result.currency,
      network: result.network,
      status: String(result.status),
    };
  }

  @GrpcMethod("BillingService", "ProcessPaymentWebhook")
  async processPaymentWebhook(data: {
    providerPaymentId: string;
    invoiceId?: string;
    status: string;
    actuallyPaid: string;
    orderId: string;
  }) {
    // Try team payment first, then campaign fallback
    const teamResult = await this.cryptoPaymentService.processWebhook(data);
    if (teamResult.processed) return teamResult;
    return this.campaignCryptoPaymentService.processWebhook(data);
  }

  @GrpcMethod("BillingService", "GetPaymentStatus")
  async getPaymentStatus(data: { paymentId: string }) {
    const result = await this.cryptoPaymentService.getPaymentStatus(
      data.paymentId,
    );
    return {
      paymentId: result.id,
      status: result.status,
      confirmations: result.confirmations,
    };
  }

  @GrpcMethod("BillingService", "GetPendingPayment")
  async getPendingPayment(data: { teamId: string }) {
    const result = await this.cryptoPaymentService.getPendingPayment(
      data.teamId,
    );
    if (!result) {
      return {
        found: false,
        paymentId: "",
        status: "",
        amount: "",
        currency: "",
        network: "",
      };
    }
    return {
      found: true,
      paymentId: result.paymentId,
      walletAddress: result.walletAddress ?? undefined,
      invoiceUrl: result.invoiceUrl ?? undefined,
      amount: result.amount,
      currency: result.currency,
      network: result.network,
      status: result.status,
    };
  }

  @GrpcMethod("BillingService", "GetEstimate")
  async getEstimate(data: { amount: string; currency: string }) {
    const result = await this.nowPayments.getEstimate({
      amount: parseFloat(data.amount),
      currency: data.currency,
    });
    return {
      estimatedAmount: result.estimatedAmount,
      currency: result.currency,
    };
  }

  // ─── Campaign balance ─────────────────────────────────────────────────────

  @GrpcMethod("BillingService", "GetCampaignStoredBalance")
  async getCampaignStoredBalance(data: { campaignId: string }) {
    const result = await this.campaignBalanceService.getCampaignBalance(
      data.campaignId,
    );
    return {
      campaignId: result.campaignId,
      balance: result.balance.toString(),
      currency: result.currency,
      updatedAt: result.updatedAt.toISOString(),
    };
  }

  @GrpcMethod("BillingService", "GetCampaignOperationsHistory")
  async getCampaignOperationsHistory(data: {
    campaignId: string;
    pagination?: { limit?: number; offset?: number };
    type?: string;
    dateFrom?: string;
    dateTo?: string;
  }) {
    const result = await this.campaignBalanceService.getOperationsHistory({
      campaignId: data.campaignId,
      type: data.type as BalanceOperationType | undefined,
      dateFrom: data.dateFrom ? new Date(data.dateFrom) : undefined,
      dateTo: data.dateTo ? new Date(data.dateTo) : undefined,
      skip: data.pagination?.offset ?? 0,
      take: data.pagination?.limit ?? 20,
    });
    return {
      total: result.total,
      items: result.items.map((op) => ({
        id: op.id,
        type: op.type,
        amount: op.amount.toString(),
        currency: op.currency,
        balanceBefore: op.balanceBefore.toString(),
        balanceAfter: op.balanceAfter.toString(),
        status: op.status,
        createdAt: op.createdAt.toISOString(),
        referenceType: op.referenceType ?? undefined,
        referenceId: op.referenceId ?? undefined,
        reason: op.reason ?? undefined,
        comment: op.comment ?? undefined,
        createdById: op.createdById ?? undefined,
        createdByName: op.createdByName ?? undefined,
        initiatedByName: op.initiatedByName ?? undefined,
      })),
    };
  }

  @GrpcMethod("BillingService", "ManualCampaignCredit")
  async manualCampaignCredit(data: {
    campaignId: string;
    amount: string;
    currency: string;
    reason: string;
    comment?: string;
    createdById: string;
    createdByName?: string;
  }) {
    const op = await this.campaignBalanceService.credit({
      campaignId: data.campaignId,
      amount: new Decimal(data.amount),
      type: BalanceOperationType.manual_credit,
      createdById: data.createdById,
      createdByName: data.createdByName,
      reason: data.reason,
      comment: data.comment,
    });
    return this.mapOperationResponse(op);
  }

  @GrpcMethod("BillingService", "ManualCampaignDebit")
  async manualCampaignDebit(data: {
    campaignId: string;
    amount: string;
    currency: string;
    reason: string;
    comment?: string;
    createdById: string;
    createdByName?: string;
  }) {
    const op = await this.campaignBalanceService.debit({
      campaignId: data.campaignId,
      amount: new Decimal(data.amount),
      type: BalanceOperationType.manual_debit,
      allowNegative: true,
      createdById: data.createdById,
      createdByName: data.createdByName,
      reason: data.reason,
      comment: data.comment,
    });
    return this.mapOperationResponse(op);
  }

  @GrpcMethod("BillingService", "ReserveCampaignDomainFunds")
  async reserveCampaignDomainFunds(data: {
    campaignId: string;
    amount: string;
    referenceId: string;
  }) {
    const result = await this.campaignBalanceService.reserveForDomain(
      data.campaignId,
      new Decimal(data.amount),
      data.referenceId,
    );
    return {
      reservationId: result.reservationId,
      balanceBefore: result.balanceBefore.toString(),
      balanceAfter: result.balanceAfter.toString(),
    };
  }

  @GrpcMethod("BillingService", "ConfirmCampaignDomainCharge")
  async confirmCampaignDomainCharge(data: { reservationId: string }) {
    const op = await this.campaignBalanceService.confirmDomainCharge(
      data.reservationId,
    );
    return this.mapOperationResponse(op);
  }

  @GrpcMethod("BillingService", "RefundCampaignDomainCharge")
  async refundCampaignDomainCharge(data: { reservationId: string }) {
    const op = await this.campaignBalanceService.refundDomainCharge(
      data.reservationId,
    );
    return this.mapOperationResponse(op);
  }

  @GrpcMethod("BillingService", "CreateCampaignCryptoPayment")
  async createCampaignCryptoPayment(data: {
    campaignId: string;
    amount: string;
    paymentMethod: string;
    createdByName?: string;
  }) {
    const result = await this.campaignCryptoPaymentService.createPayment({
      campaignId: data.campaignId,
      amount: new Decimal(data.amount),
      paymentMethod: data.paymentMethod as "direct" | "invoice",
      initiatedByName: data.createdByName,
    });
    return {
      paymentId: result.paymentId,
      walletAddress: result.walletAddress ?? undefined,
      invoiceUrl: result.invoiceUrl ?? undefined,
      qrCode: result.qrCode ?? undefined,
      amount: result.amount,
      currency: result.currency,
      network: result.network,
      status: String(result.status),
    };
  }

  @GrpcMethod("BillingService", "GetCampaignPaymentStatus")
  async getCampaignPaymentStatus(data: { paymentId: string }) {
    const result = await this.campaignCryptoPaymentService.getPaymentStatus(
      data.paymentId,
    );
    return {
      paymentId: result.id,
      status: result.status,
      confirmations: result.confirmations,
    };
  }

  @GrpcMethod("BillingService", "GetCampaignPendingPayment")
  async getCampaignPendingPayment(data: { campaignId: string }) {
    const result = await this.campaignCryptoPaymentService.getPendingPayment(
      data.campaignId,
    );
    if (!result) {
      return {
        found: false,
        paymentId: "",
        status: "",
        amount: "",
        currency: "",
        network: "",
      };
    }
    return {
      found: true,
      paymentId: result.paymentId,
      walletAddress: result.walletAddress ?? undefined,
      invoiceUrl: result.invoiceUrl ?? undefined,
      amount: result.amount,
      currency: result.currency,
      network: result.network,
      status: result.status,
    };
  }

  private mapOperationResponse = (op: {
    id: string;
    type: string;
    amount: { toString(): string };
    balanceBefore: { toString(): string };
    balanceAfter?: { toString(): string };
    status: string;
    createdAt: Date;
  }) => ({
    id: op.id,
    type: op.type,
    amount: op.amount.toString(),
    balanceBefore: op.balanceBefore.toString(),
    balanceAfter: (op.balanceAfter ?? op.balanceBefore).toString(),
    status: op.status,
    createdAt: op.createdAt.toISOString(),
  });
}
