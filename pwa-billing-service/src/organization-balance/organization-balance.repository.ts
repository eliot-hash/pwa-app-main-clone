import { Injectable } from "@nestjs/common";
import {
  BalanceOperationType,
  OperationStatus,
  Prisma,
} from "../../../pwa-prisma/src";
import { PrismaService } from "../../../pwa-prisma/src/prisma.service";
import Decimal from "decimal.js";

export interface CreateOrganizationOperationParams {
  orgId: string;
  type: BalanceOperationType;
  amount: Decimal;
  balanceBefore: Decimal;
  balanceAfter: Decimal;
  status?: OperationStatus;
  referenceType?: string;
  referenceId?: string;
  createdById?: string;
  createdByName?: string;
  initiatedByName?: string;
  reason?: string;
  comment?: string;
  currency?: string;
}

export interface FindOrganizationOperationsParams {
  orgId: string;
  type?: BalanceOperationType;
  dateFrom?: Date;
  dateTo?: Date;
  skip?: number;
  take?: number;
}

@Injectable()
export class OrganizationBalanceRepository {
  constructor(private readonly prisma: PrismaService) {}

  getOrCreateOrganizationBalance = async (
    tx: Prisma.TransactionClient,
    orgId: string,
  ) => {
    return tx.organizationBalance.upsert({
      where: { orgId },
      update: {},
      create: { orgId, balance: new Decimal(0), currency: "USD" },
    });
  };

  updateOrganizationBalance = async (
    tx: Prisma.TransactionClient,
    orgId: string,
    balance: Decimal,
  ) => {
    return tx.organizationBalance.update({
      where: { orgId },
      data: { balance },
    });
  };

  createOperation = async (
    tx: Prisma.TransactionClient,
    params: CreateOrganizationOperationParams,
  ) => {
    return tx.organizationBalanceOperation.create({
      data: {
        orgId: params.orgId,
        type: params.type,
        amount: params.amount,
        currency: params.currency ?? "USD",
        balanceBefore: params.balanceBefore,
        balanceAfter: params.balanceAfter,
        status: params.status ?? OperationStatus.completed,
        referenceType: params.referenceType,
        referenceId: params.referenceId,
        createdById: params.createdById,
        createdByName: params.createdByName,
        initiatedByName: params.initiatedByName,
        reason: params.reason,
        comment: params.comment,
      },
    });
  };

  findOperationByReference = async (
    referenceType: string,
    referenceId: string,
  ) => {
    return this.prisma.organizationBalanceOperation.findFirst({
      where: { referenceType, referenceId },
    });
  };

  findOperationByReferenceInTx = async (
    tx: Prisma.TransactionClient,
    referenceType: string,
    referenceId: string,
  ) => {
    return tx.organizationBalanceOperation.findFirst({
      where: { referenceType, referenceId },
    });
  };

  findOperationById = async (id: string) => {
    return this.prisma.organizationBalanceOperation.findUnique({ where: { id } });
  };

  updateOperationStatus = async (
    tx: Prisma.TransactionClient,
    id: string,
    status: OperationStatus,
  ) => {
    return tx.organizationBalanceOperation.update({
      where: { id },
      data: { status },
    });
  };

  updateOperationStatusIf = async (
    tx: Prisma.TransactionClient,
    id: string,
    from: OperationStatus,
    to: OperationStatus,
  ) => {
    return tx.organizationBalanceOperation.updateMany({
      where: { id, status: from },
      data: { status: to },
    });
  };

  findOperations = async (params: FindOrganizationOperationsParams) => {
    const where: Prisma.OrganizationBalanceOperationWhereInput = {
      orgId: params.orgId,
    };
    if (params.type) where.type = params.type;
    if (params.dateFrom || params.dateTo) {
      where.createdAt = {};
      if (params.dateFrom) where.createdAt.gte = params.dateFrom;
      if (params.dateTo) where.createdAt.lte = params.dateTo;
    }

    const [items, total] = await Promise.all([
      this.prisma.organizationBalanceOperation.findMany({
        where,
        skip: params.skip ?? 0,
        take: params.take ?? 20,
        orderBy: { createdAt: "desc" },
      }),
      this.prisma.organizationBalanceOperation.count({ where }),
    ]);
    return { items, total };
  };

  getOrganizationBalance = async (orgId: string) => {
    return this.prisma.organizationBalance.findUnique({ where: { orgId } });
  };

  findExpiredReservations = async (olderThanMinutes: number) => {
    const cutoff = new Date(Date.now() - olderThanMinutes * 60 * 1000);
    return this.prisma.organizationBalanceOperation.findMany({
      where: {
        type: BalanceOperationType.domain_purchase,
        status: OperationStatus.pending,
        createdAt: { lt: cutoff },
      },
    });
  };

  prismaClient = () => this.prisma;
}
