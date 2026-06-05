import { Injectable } from "@nestjs/common";
import {
  PrismaService,
  Prisma,
  BalanceOperationType,
  OperationStatus,
} from "../../../pwa-prisma/src";
import Decimal from "decimal.js";

export interface CreateOperationParams {
  teamId: string;
  campaignId?: string;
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

export interface FindOperationsParams {
  teamId: string;
  type?: BalanceOperationType;
  dateFrom?: Date;
  dateTo?: Date;
  skip?: number;
  take?: number;
}

@Injectable()
export class BalanceRepository {
  constructor(private readonly prisma: PrismaService) {}

  getOrCreateTeamBalance = async (
    tx: Prisma.TransactionClient,
    teamId: string,
  ) => {
    return tx.teamBalance.upsert({
      where: { teamId },
      create: { teamId, balance: new Decimal(0), currency: "USD" },
      update: {},
    });
  };

  updateTeamBalance = async (
    tx: Prisma.TransactionClient,
    teamId: string,
    balance: Decimal,
  ) => {
    return tx.teamBalance.update({
      where: { teamId },
      data: { balance },
    });
  };

  createOperation = async (
    tx: Prisma.TransactionClient,
    params: CreateOperationParams,
  ) => {
    const campaignId =
      params.campaignId ?? (await this.findTeamCampaignId(tx, params.teamId));

    return tx.balanceOperation.create({
      data: {
        teamId: params.teamId,
        campaignId,
        type: params.type,
        amount: params.amount,
        balanceBefore: params.balanceBefore,
        balanceAfter: params.balanceAfter,
        status: params.status ?? OperationStatus.completed,
        referenceType: params.referenceType ?? null,
        referenceId: params.referenceId ?? null,
        createdById: params.createdById ?? null,
        createdByName: params.createdByName ?? null,
        initiatedByName: params.initiatedByName ?? null,
        reason: params.reason ?? null,
        comment: params.comment ?? null,
        currency: params.currency ?? "USD",
      },
    });
  };

  findTeamCampaignId = async (
    tx: Prisma.TransactionClient,
    teamId: string,
  ): Promise<string | null> => {
    const team = await tx.team.findUnique({
      where: { id: teamId },
      select: { campaignId: true },
    });
    return team?.campaignId ?? null;
  };

  findOperationByReference = async (
    referenceType: string,
    referenceId: string,
  ) => {
    return this.prisma.balanceOperation.findFirst({
      where: { referenceType, referenceId },
    });
  };

  findOperationByReferenceInTx = async (
    tx: Prisma.TransactionClient,
    referenceType: string,
    referenceId: string,
  ) => {
    return tx.balanceOperation.findFirst({
      where: { referenceType, referenceId },
    });
  };

  findOperationById = async (id: string) => {
    return this.prisma.balanceOperation.findUnique({ where: { id } });
  };

  updateOperationStatus = async (
    tx: Prisma.TransactionClient,
    id: string,
    status: OperationStatus,
  ) => {
    return tx.balanceOperation.update({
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
    return tx.balanceOperation.updateMany({
      where: { id, status: from },
      data: { status: to },
    });
  };

  findOperations = async (params: FindOperationsParams) => {
    const where: Prisma.BalanceOperationWhereInput = {
      teamId: params.teamId,
      ...(params.type && { type: params.type }),
      ...(params.dateFrom || params.dateTo
        ? {
            createdAt: {
              ...(params.dateFrom && { gte: params.dateFrom }),
              ...(params.dateTo && { lte: params.dateTo }),
            },
          }
        : {}),
    };

    const [items, total] = await Promise.all([
      this.prisma.balanceOperation.findMany({
        where,
        skip: params.skip ?? 0,
        take: params.take ?? 20,
        orderBy: { createdAt: "desc" },
      }),
      this.prisma.balanceOperation.count({ where }),
    ]);

    return { items, total };
  };

  getTeamBalance = async (teamId: string) => {
    return this.prisma.teamBalance.findUnique({ where: { teamId } });
  };

  getCampaignTeamBalances = async (campaignId: string) => {
    return this.prisma.teamBalance.findMany({
      where: { team: { campaignId } },
      include: { team: { select: { id: true, name: true } } },
    });
  };

  findExpiredReservations = async (olderThanMinutes: number) => {
    const cutoff = new Date(Date.now() - olderThanMinutes * 60 * 1000);
    return this.prisma.balanceOperation.findMany({
      where: {
        type: BalanceOperationType.domain_purchase,
        status: OperationStatus.pending,
        createdAt: { lt: cutoff },
      },
    });
  };

  prismaClient = () => this.prisma;
}
