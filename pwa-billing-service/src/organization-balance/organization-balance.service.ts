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
  OrganizationBalanceRepository,
  FindOrganizationOperationsParams,
} from "./organization-balance.repository";
import { AuditService } from "../audit/audit.service";

export interface CreditParams {
  orgId: string;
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
export class OrganizationBalanceService {
  private readonly logger = new Logger(OrganizationBalanceService.name);

  constructor(
    private readonly repo: OrganizationBalanceRepository,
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
      `Crediting organization=${params.orgId} amount=${params.amount.toString()} type=${params.type}`,
    );
    const prisma = this.repo.prismaClient();
    return prisma.$transaction(
      async (tx) => {
        const balance = await this.repo.getOrCreateOrganizationBalance(
          tx,
          params.orgId,
        );
        const balanceBefore = balance.balance;
        const balanceAfter = balanceBefore.plus(params.amount);

        const op = await this.repo.createOperation(tx, {
          orgId: params.orgId,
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

        await this.repo.updateOrganizationBalance(
          tx,
          params.orgId,
          balanceAfter,
        );

        await this.audit.log({
          action: `organization.balance.${params.type}`,
          entityType: "OrganizationBalanceOperation",
          entityId: op.id,
          newValue: {
            orgId: params.orgId,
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

    const balance = await this.repo.getOrCreateOrganizationBalance(
      tx,
      params.orgId,
    );
    const balanceBefore = balance.balance;
    const balanceAfter = balanceBefore.plus(params.amount);

    const op = await this.repo.createOperation(tx, {
      orgId: params.orgId,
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

    await this.repo.updateOrganizationBalance(tx, params.orgId, balanceAfter);

    await this.audit.log({
      action: `organization.balance.${params.type}`,
      entityType: "OrganizationBalanceOperation",
      entityId: op.id,
      newValue: {
        orgId: params.orgId,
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
      `Debiting organization=${params.orgId} amount=${params.amount.toString()} type=${params.type}`,
    );
    const prisma = this.repo.prismaClient();
    return prisma.$transaction(
      async (tx) => {
        const balance = await this.repo.getOrCreateOrganizationBalance(
          tx,
          params.orgId,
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
          orgId: params.orgId,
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

        await this.repo.updateOrganizationBalance(
          tx,
          params.orgId,
          balanceAfter,
        );

        return { ...op, balanceAfter };
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
    );
  };

  reserveForDomain = async (
    orgId: string,
    amount: Decimal,
    referenceId: string,
  ) => {
    this.logger.log(
      `Reserving domain funds organization=${orgId} amount=${amount.toString()} ref=${referenceId}`,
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

        const balance = await this.repo.getOrCreateOrganizationBalance(
          tx,
          orgId,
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
          orgId,
          type: BalanceOperationType.domain_purchase,
          amount: amount.negated(),
          balanceBefore,
          balanceAfter,
          status: OperationStatus.pending,
          referenceType: "domain",
          referenceId,
        });

        await this.repo.updateOrganizationBalance(tx, orgId, balanceAfter);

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
    this.logger.log(`Refunding organization reservation=${reservationId}`);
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

        const balance = await this.repo.getOrCreateOrganizationBalance(
          tx,
          reservation.orgId,
        );
        const refundAmount = reservation.amount.negated();
        const balanceAfter = balance.balance.plus(refundAmount);

        const refundOp = await this.repo.createOperation(tx, {
          orgId: reservation.orgId,
          type: BalanceOperationType.refund,
          amount: refundAmount,
          balanceBefore: balance.balance,
          balanceAfter,
          status: OperationStatus.completed,
          referenceType: "domain_reservation",
          referenceId: reservationId,
        });

        await this.repo.updateOrganizationBalance(
          tx,
          reservation.orgId,
          balanceAfter,
        );

        return refundOp;
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
    );
  };

  getOrganizationBalance = async (orgId: string) => {
    const balance = await this.repo.getOrganizationBalance(orgId);
    return {
      orgId,
      balance: balance?.balance ?? new Decimal(0),
      currency: balance?.currency ?? "USD",
      updatedAt: balance?.updatedAt ?? new Date(),
    };
  };

  getOperationsHistory = async (params: FindOrganizationOperationsParams) => {
    return this.repo.findOperations(params);
  };
}
