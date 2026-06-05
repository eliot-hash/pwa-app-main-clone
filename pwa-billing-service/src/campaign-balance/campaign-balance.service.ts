import { Injectable, Logger } from "@nestjs/common";
import { RpcException } from "@nestjs/microservices";
import { status } from "@grpc/grpc-js";
import {
  BalanceOperationType,
  OperationStatus,
  Prisma,
} from "../../../pwa-prisma/src";
import Decimal from "decimal.js";
import {
  CampaignBalanceRepository,
  FindCampaignOperationsParams,
} from "./campaign-balance.repository";
import { AuditService } from "../audit/audit.service";

export interface CreditParams {
  campaignId: string;
  amount: Decimal;
  type: BalanceOperationType;
  referenceType?: string;
  referenceId?: string;
  createdById?: string;
  createdByName?: string;
  initiatedByName?: string;
  reason?: string;
  comment?: string;
}

export interface DebitParams extends CreditParams {
  allowNegative?: boolean;
}

@Injectable()
export class CampaignBalanceService {
  private readonly logger = new Logger(CampaignBalanceService.name);

  constructor(
    private readonly repo: CampaignBalanceRepository,
    private readonly audit: AuditService,
  ) {}

  credit = async (params: CreditParams) => {
    if (params.referenceType && params.referenceId) {
      const existing = await this.repo.findOperationByReference(
        params.referenceType,
        params.referenceId,
      );
      if (existing) return existing;
    }

    // Intent log before the financial transaction so a mid-transaction crash
    // still leaves a trace of what was attempted (audit row only lands on success).
    this.logger.log(
      `Crediting campaign=${params.campaignId} amount=${params.amount.toString()} type=${params.type}`,
    );
    const prisma = this.repo.prismaClient();
    return prisma.$transaction(
      async (tx) => {
        const balance = await this.repo.getOrCreateCampaignBalance(
          tx,
          params.campaignId,
        );
        const balanceBefore = balance.balance;
        const balanceAfter = balanceBefore.plus(params.amount);

        const op = await this.repo.createOperation(tx, {
          campaignId: params.campaignId,
          type: params.type,
          amount: params.amount,
          balanceBefore,
          balanceAfter,
          status: OperationStatus.completed,
          referenceType: params.referenceType,
          referenceId: params.referenceId,
          createdById: params.createdById,
          createdByName: params.createdByName,
          initiatedByName: params.initiatedByName,
          reason: params.reason,
          comment: params.comment,
        });

        await this.repo.updateCampaignBalance(
          tx,
          params.campaignId,
          balanceAfter,
        );

        await this.audit.log({
          action: `campaign.balance.${params.type}`,
          entityType: "CampaignBalanceOperation",
          entityId: op.id,
          newValue: {
            campaignId: params.campaignId,
            amount: params.amount.toString(),
            balanceBefore: balanceBefore.toString(),
            balanceAfter: balanceAfter.toString(),
          },
        });

        return { ...op, balanceAfter };
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
    );
  };

  creditInTransaction = async (
    tx: Prisma.TransactionClient,
    params: CreditParams,
  ) => {
    if (params.referenceType && params.referenceId) {
      const existing = await this.repo.findOperationByReferenceInTx(
        tx,
        params.referenceType,
        params.referenceId,
      );
      if (existing) return existing;
    }

    const balance = await this.repo.getOrCreateCampaignBalance(
      tx,
      params.campaignId,
    );
    const balanceBefore = balance.balance;
    const balanceAfter = balanceBefore.plus(params.amount);

    const op = await this.repo.createOperation(tx, {
      campaignId: params.campaignId,
      type: params.type,
      amount: params.amount,
      balanceBefore,
      balanceAfter,
      status: OperationStatus.completed,
      referenceType: params.referenceType,
      referenceId: params.referenceId,
      createdById: params.createdById,
      createdByName: params.createdByName,
      initiatedByName: params.initiatedByName,
      reason: params.reason,
      comment: params.comment,
    });

    await this.repo.updateCampaignBalance(tx, params.campaignId, balanceAfter);

    await this.audit.log({
      action: `campaign.balance.${params.type}`,
      entityType: "CampaignBalanceOperation",
      entityId: op.id,
      newValue: {
        campaignId: params.campaignId,
        amount: params.amount.toString(),
        balanceBefore: balanceBefore.toString(),
        balanceAfter: balanceAfter.toString(),
      },
    });

    return { ...op, balanceAfter };
  };

  debit = async (params: DebitParams) => {
    if (params.referenceType && params.referenceId) {
      const existing = await this.repo.findOperationByReference(
        params.referenceType,
        params.referenceId,
      );
      if (existing) return existing;
    }

    this.logger.log(
      `Debiting campaign=${params.campaignId} amount=${params.amount.toString()} type=${params.type}`,
    );
    const prisma = this.repo.prismaClient();
    return prisma.$transaction(
      async (tx) => {
        const balance = await this.repo.getOrCreateCampaignBalance(
          tx,
          params.campaignId,
        );
        const balanceBefore = balance.balance;
        const balanceAfter = balanceBefore.minus(params.amount);

        if (!params.allowNegative && balanceAfter.isNegative()) {
          throw new RpcException({
            code: status.FAILED_PRECONDITION,
            message: "Insufficient balance",
          });
        }

        const op = await this.repo.createOperation(tx, {
          campaignId: params.campaignId,
          type: params.type,
          amount: params.amount.negated(),
          balanceBefore,
          balanceAfter,
          status: OperationStatus.completed,
          referenceType: params.referenceType,
          referenceId: params.referenceId,
          createdById: params.createdById,
          createdByName: params.createdByName,
          initiatedByName: params.initiatedByName,
          reason: params.reason,
          comment: params.comment,
        });

        await this.repo.updateCampaignBalance(
          tx,
          params.campaignId,
          balanceAfter,
        );

        return { ...op, balanceAfter };
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
    );
  };

  reserveForDomain = async (
    campaignId: string,
    amount: Decimal,
    referenceId: string,
  ) => {
    this.logger.log(
      `Reserving domain funds campaign=${campaignId} amount=${amount.toString()} ref=${referenceId}`,
    );
    const prisma = this.repo.prismaClient();
    return prisma.$transaction(
      async (tx) => {
        const existing = await this.repo.findOperationByReferenceInTx(
          tx,
          "domain",
          referenceId,
        );
        if (existing) {
          return {
            reservationId: existing.id,
            balanceBefore: existing.balanceBefore,
            balanceAfter: existing.balanceAfter,
          };
        }

        const balance = await this.repo.getOrCreateCampaignBalance(
          tx,
          campaignId,
        );
        const balanceBefore = balance.balance;
        const balanceAfter = balanceBefore.minus(amount);

        if (balanceAfter.isNegative()) {
          throw new RpcException({
            code: status.FAILED_PRECONDITION,
            message: "Insufficient balance",
          });
        }

        const op = await this.repo.createOperation(tx, {
          campaignId,
          type: BalanceOperationType.domain_purchase,
          amount: amount.negated(),
          balanceBefore,
          balanceAfter,
          status: OperationStatus.pending,
          referenceType: "domain",
          referenceId,
        });

        await this.repo.updateCampaignBalance(tx, campaignId, balanceAfter);

        return { reservationId: op.id, balanceBefore, balanceAfter };
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
    );
  };

  confirmDomainCharge = async (reservationId: string) => {
    const operation = await this.repo.findOperationById(reservationId);
    if (!operation) {
      throw new RpcException({
        code: status.NOT_FOUND,
        message: "Reservation not found",
      });
    }
    return this.repo.prismaClient().$transaction(async (tx) => {
      const { count } = await this.repo.updateOperationStatusIf(
        tx,
        reservationId,
        OperationStatus.pending,
        OperationStatus.completed,
      );
      if (count === 0) {
        this.logger.warn(
          `Reservation ${reservationId} not pending — skipping confirm (already processed)`,
        );
        return operation;
      }
      return { ...operation, status: OperationStatus.completed };
    });
  };

  refundDomainCharge = async (reservationId: string) => {
    this.logger.log(`Refunding campaign reservation=${reservationId}`);
    const prisma = this.repo.prismaClient();
    return prisma.$transaction(
      async (tx) => {
        const reservation = await this.repo.findOperationById(reservationId);
        if (!reservation) {
          throw new RpcException({
            code: status.NOT_FOUND,
            message: "Reservation not found",
          });
        }

        const { count } = await this.repo.updateOperationStatusIf(
          tx,
          reservationId,
          OperationStatus.pending,
          OperationStatus.reversed,
        );
        if (count === 0) {
          this.logger.warn(
            `Reservation ${reservationId} not pending — skipping refund (already processed)`,
          );
          return reservation;
        }

        const balance = await this.repo.getOrCreateCampaignBalance(
          tx,
          reservation.campaignId,
        );
        const refundAmount = reservation.amount.negated();
        const balanceAfter = balance.balance.plus(refundAmount);

        const refundOp = await this.repo.createOperation(tx, {
          campaignId: reservation.campaignId,
          type: BalanceOperationType.refund,
          amount: refundAmount,
          balanceBefore: balance.balance,
          balanceAfter,
          status: OperationStatus.completed,
          referenceType: "domain_reservation",
          referenceId: reservationId,
        });

        await this.repo.updateCampaignBalance(
          tx,
          reservation.campaignId,
          balanceAfter,
        );

        return refundOp;
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
    );
  };

  getCampaignBalance = async (campaignId: string) => {
    const balance = await this.repo.getCampaignBalance(campaignId);
    return {
      campaignId,
      balance: balance?.balance ?? new Decimal(0),
      currency: balance?.currency ?? "USD",
      updatedAt: balance?.updatedAt ?? new Date(),
    };
  };

  getOperationsHistory = async (params: FindCampaignOperationsParams) => {
    return this.repo.findOperations(params);
  };
}
