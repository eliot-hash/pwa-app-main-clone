import { Injectable } from "@nestjs/common";
import {
  BalanceOperationType,
  OperationStatus,
  Prisma,
} from "../../../pwa-prisma/src";
import { PrismaService } from "../../../pwa-prisma/src/prisma.service";
import Decimal from "decimal.js";

export interface CreateCampaignOperationParams {
  campaignId: string;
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

export interface FindCampaignOperationsParams {
  campaignId: string;
  type?: BalanceOperationType;
  dateFrom?: Date;
  dateTo?: Date;
  skip?: number;
  take?: number;
}

@Injectable()
export class CampaignBalanceRepository {
  constructor(private readonly prisma: PrismaService) {}

  getOrCreateCampaignBalance = async (
    tx: Prisma.TransactionClient,
    campaignId: string,
  ) => {
    return tx.campaignBalance.upsert({
      where: { campaignId },
      update: {},
      create: { campaignId, balance: new Decimal(0), currency: "USD" },
    });
  };

  updateCampaignBalance = async (
    tx: Prisma.TransactionClient,
    campaignId: string,
    balance: Decimal,
  ) => {
    return tx.campaignBalance.update({
      where: { campaignId },
      data: { balance },
    });
  };

  createOperation = async (
    tx: Prisma.TransactionClient,
    params: CreateCampaignOperationParams,
  ) => {
    return tx.campaignBalanceOperation.create({
      data: {
        campaignId: params.campaignId,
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
    return this.prisma.campaignBalanceOperation.findFirst({
      where: { referenceType, referenceId },
    });
  };

  findOperationByReferenceInTx = async (
    tx: Prisma.TransactionClient,
    referenceType: string,
    referenceId: string,
  ) => {
    return tx.campaignBalanceOperation.findFirst({
      where: { referenceType, referenceId },
    });
  };

  findOperationById = async (id: string) => {
    return this.prisma.campaignBalanceOperation.findUnique({ where: { id } });
  };

  updateOperationStatus = async (
    tx: Prisma.TransactionClient,
    id: string,
    status: OperationStatus,
  ) => {
    return tx.campaignBalanceOperation.update({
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
    return tx.campaignBalanceOperation.updateMany({
      where: { id, status: from },
      data: { status: to },
    });
  };

  findOperations = async (params: FindCampaignOperationsParams) => {
    const where: Prisma.CampaignBalanceOperationWhereInput = {
      campaignId: params.campaignId,
    };
    if (params.type) where.type = params.type;
    if (params.dateFrom || params.dateTo) {
      where.createdAt = {};
      if (params.dateFrom) where.createdAt.gte = params.dateFrom;
      if (params.dateTo) where.createdAt.lte = params.dateTo;
    }

    const [items, total] = await Promise.all([
      this.prisma.campaignBalanceOperation.findMany({
        where,
        skip: params.skip ?? 0,
        take: params.take ?? 20,
        orderBy: { createdAt: "desc" },
      }),
      this.prisma.campaignBalanceOperation.count({ where }),
    ]);
    return { items, total };
  };

  getCampaignBalance = async (campaignId: string) => {
    return this.prisma.campaignBalance.findUnique({ where: { campaignId } });
  };

  findExpiredReservations = async (olderThanMinutes: number) => {
    const cutoff = new Date(Date.now() - olderThanMinutes * 60 * 1000);
    return this.prisma.campaignBalanceOperation.findMany({
      where: {
        type: BalanceOperationType.domain_purchase,
        status: OperationStatus.pending,
        createdAt: { lt: cutoff },
      },
    });
  };

  prismaClient = () => this.prisma;
}
