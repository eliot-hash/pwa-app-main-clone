import { Injectable, Logger } from "@nestjs/common";
import { RpcException } from "@nestjs/microservices";
import { status } from "@grpc/grpc-js";
import {
  BalanceOperationType,
  OperationStatus,
  Prisma,
} from "../../../pwa-prisma/src";
import Decimal from "decimal.js";
import { BalanceRepository, FindOperationsParams } from "./balance.repository";
import { AuditService } from "../audit/audit.service";

export interface CreditParams {
  teamId: string;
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

export interface DebitParams {
  teamId: string;
  amount: Decimal;
  type: BalanceOperationType;
  allowNegative: boolean;
  referenceType?: string;
  referenceId?: string;
  createdById?: string;
  createdByName?: string;
  reason?: string;
  comment?: string;
}

@Injectable()
export class BalanceService {
  private readonly logger = new Logger(BalanceService.name);

  constructor(
    private readonly repo: BalanceRepository,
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
      `Crediting team=${params.teamId} amount=${params.amount.toString()} type=${params.type}`,
    );
    return this.repo.prismaClient().$transaction(
      async (tx: Prisma.TransactionClient) => {
        const teamBalance = await this.repo.getOrCreateTeamBalance(
          tx,
          params.teamId,
        );
        const balanceBefore = new Decimal(teamBalance.balance.toString());
        const balanceAfter = balanceBefore.plus(params.amount);

        const operation = await this.repo.createOperation(tx, {
          teamId: params.teamId,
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

        await this.repo.updateTeamBalance(tx, params.teamId, balanceAfter);

        await this.audit.log({
          userId: params.createdById,
          teamId: params.teamId,
          action: `balance.${params.type}`,
          entityType: "BalanceOperation",
          entityId: operation.id,
          newValue: {
            amount: params.amount.toString(),
            balanceAfter: balanceAfter.toString(),
          },
        });

        return { ...operation, balanceAfter };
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

    const teamBalance = await this.repo.getOrCreateTeamBalance(
      tx,
      params.teamId,
    );
    const balanceBefore = new Decimal(teamBalance.balance.toString());
    const balanceAfter = balanceBefore.plus(params.amount);

    const operation = await this.repo.createOperation(tx, {
      teamId: params.teamId,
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

    await this.repo.updateTeamBalance(tx, params.teamId, balanceAfter);

    await this.audit.log({
      userId: params.createdById,
      teamId: params.teamId,
      action: `balance.${params.type}`,
      entityType: "BalanceOperation",
      entityId: operation.id,
      newValue: {
        amount: params.amount.toString(),
        balanceAfter: balanceAfter.toString(),
      },
    });

    return { ...operation, balanceAfter };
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
      `Debiting team=${params.teamId} amount=${params.amount.toString()} type=${params.type}`,
    );
    return this.repo.prismaClient().$transaction(
      async (tx: Prisma.TransactionClient) => {
        const teamBalance = await this.repo.getOrCreateTeamBalance(
          tx,
          params.teamId,
        );
        const balanceBefore = new Decimal(teamBalance.balance.toString());
        const balanceAfter = balanceBefore.minus(params.amount);

        if (!params.allowNegative && balanceAfter.isNegative()) {
          throw new RpcException({
            code: status.FAILED_PRECONDITION,
            message: "Insufficient balance",
          });
        }

        const operation = await this.repo.createOperation(tx, {
          teamId: params.teamId,
          type: params.type,
          amount: params.amount.negated(),
          balanceBefore,
          balanceAfter,
          status: OperationStatus.completed,
          referenceType: params.referenceType,
          referenceId: params.referenceId,
          createdById: params.createdById,
          createdByName: params.createdByName,
          reason: params.reason,
          comment: params.comment,
        });

        await this.repo.updateTeamBalance(tx, params.teamId, balanceAfter);

        await this.audit.log({
          userId: params.createdById,
          teamId: params.teamId,
          action: `balance.${params.type}`,
          entityType: "BalanceOperation",
          entityId: operation.id,
          newValue: {
            amount: operation.amount.toString(),
            balanceAfter: balanceAfter.toString(),
          },
        });

        return { ...operation, balanceAfter };
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
    );
  };

  reserveForDomain = async (
    teamId: string,
    amount: Decimal,
    referenceId: string,
  ) => {
    this.logger.log(
      `Reserving domain funds team=${teamId} amount=${amount.toString()} ref=${referenceId}`,
    );
    return this.repo.prismaClient().$transaction(
      async (tx: Prisma.TransactionClient) => {
        const existing = await this.repo.findOperationByReferenceInTx(
          tx,
          "domain",
          referenceId,
        );
        if (existing) {
          return {
            reservationId: existing.id,
            balanceBefore: new Decimal(existing.balanceBefore.toString()),
            balanceAfter: new Decimal(existing.balanceAfter.toString()),
          };
        }

        const teamBalance = await this.repo.getOrCreateTeamBalance(tx, teamId);
        const balanceBefore = new Decimal(teamBalance.balance.toString());
        const balanceAfter = balanceBefore.minus(amount);

        if (balanceAfter.isNegative()) {
          throw new RpcException({
            code: status.FAILED_PRECONDITION,
            message: "Insufficient balance",
          });
        }

        const operation = await this.repo.createOperation(tx, {
          teamId,
          type: BalanceOperationType.domain_purchase,
          amount: amount.negated(),
          balanceBefore,
          balanceAfter,
          status: OperationStatus.pending,
          referenceType: "domain",
          referenceId,
        });

        await this.repo.updateTeamBalance(tx, teamId, balanceAfter);

        await this.audit.log({
          teamId,
          action: `balance.${BalanceOperationType.domain_purchase}.reserve`,
          entityType: "BalanceOperation",
          entityId: operation.id,
          newValue: {
            amount: operation.amount.toString(),
            balanceAfter: balanceAfter.toString(),
          },
        });

        return { reservationId: operation.id, balanceBefore, balanceAfter };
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
    return this.repo
      .prismaClient()
      .$transaction(async (tx: Prisma.TransactionClient) => {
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
    const operation = await this.repo.findOperationById(reservationId);
    if (!operation) {
      throw new RpcException({
        code: status.NOT_FOUND,
        message: "Reservation not found",
      });
    }

    this.logger.log(
      `Refunding reservation=${reservationId} team=${operation.teamId}`,
    );
    return this.repo.prismaClient().$transaction(
      async (tx: Prisma.TransactionClient) => {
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
          return operation;
        }

        const refundAmount = new Decimal(operation.amount.toString()).abs();
        const teamBalance = await this.repo.getOrCreateTeamBalance(
          tx,
          operation.teamId,
        );
        const balanceBefore = new Decimal(teamBalance.balance.toString());
        const balanceAfter = balanceBefore.plus(refundAmount);

        const refundOp = await this.repo.createOperation(tx, {
          teamId: operation.teamId,
          type: BalanceOperationType.refund,
          amount: refundAmount,
          balanceBefore,
          balanceAfter,
          status: OperationStatus.completed,
          referenceType: "domain_reservation",
          referenceId: reservationId,
        });

        await this.repo.updateTeamBalance(tx, operation.teamId, balanceAfter);

        await this.audit.log({
          teamId: operation.teamId,
          action: `balance.${BalanceOperationType.refund}`,
          entityType: "BalanceOperation",
          entityId: refundOp.id,
          newValue: {
            amount: refundOp.amount.toString(),
            balanceAfter: balanceAfter.toString(),
          },
        });

        return refundOp;
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
    );
  };

  getTeamBalance = async (teamId: string) => {
    const record = await this.repo.getTeamBalance(teamId);
    return {
      teamId,
      balance: record ? new Decimal(record.balance.toString()) : new Decimal(0),
      currency: record?.currency ?? "USD",
      updatedAt: record?.updatedAt ?? new Date(),
    };
  };

  getCampaignBalance = async (campaignId: string) => {
    const teamBalances = await this.repo.getCampaignTeamBalances(campaignId);
    const total = teamBalances.reduce(
      (sum, tb) => sum.plus(new Decimal(tb.balance.toString())),
      new Decimal(0),
    );
    return {
      campaignId,
      totalBalance: total,
      currency: "USD",
      teams: teamBalances.map((tb) => ({
        teamId: tb.teamId,
        teamName: tb.team.name,
        balance: new Decimal(tb.balance.toString()),
      })),
    };
  };

  getOperationsHistory = async (params: FindOperationsParams) => {
    return this.repo.findOperations(params);
  };
}
