import { Injectable } from "@nestjs/common";
import {
  PrismaService,
  CryptoPaymentStatus,
  Prisma,
} from "../../../pwa-prisma/src";
import Decimal from "decimal.js";

export interface CreateCryptoPaymentData {
  teamId: string;
  amount: Decimal;
  providerPaymentId?: string;
  walletAddress?: string;
  invoiceUrl?: string;
  initiatedByName?: string;
}

@Injectable()
export class CryptoPaymentRepository {
  constructor(private readonly prisma: PrismaService) {}

  create = async (data: CreateCryptoPaymentData) => {
    // Denormalize campaignId from the team for easy campaign-level filtering.
    const team = await this.prisma.team.findUnique({
      where: { id: data.teamId },
      select: { campaignId: true },
    });

    return this.prisma.cryptoPayment.create({
      data: {
        teamId: data.teamId,
        campaignId: team?.campaignId ?? null,
        amount: data.amount.toDecimalPlaces(8),
        providerPaymentId: data.providerPaymentId ?? null,
        walletAddress: data.walletAddress ?? null,
        invoiceUrl: data.invoiceUrl ?? null,
        initiatedByName: data.initiatedByName ?? null,
        status: CryptoPaymentStatus.waiting,
      },
    });
  };

  update = async (
    id: string,
    data: {
      providerPaymentId?: string;
      walletAddress?: string;
      status?: CryptoPaymentStatus;
      confirmations?: number;
      confirmedAt?: Date | null;
    },
  ) => {
    return this.prisma.cryptoPayment.update({ where: { id }, data });
  };

  updateWithTx = async (
    tx: Prisma.TransactionClient,
    id: string,
    data: {
      providerPaymentId?: string;
      walletAddress?: string;
      status?: CryptoPaymentStatus;
      confirmations?: number;
      confirmedAt?: Date | null;
    },
  ) => {
    return tx.cryptoPayment.update({ where: { id }, data });
  };

  prismaClient = () => this.prisma;

  findByProviderPaymentId = async (providerPaymentId: string) => {
    return this.prisma.cryptoPayment.findUnique({
      where: { providerPaymentId },
    });
  };

  findById = async (id: string) => {
    return this.prisma.cryptoPayment.findUnique({ where: { id } });
  };

  expireWaitingByTeamId = async (teamId: string) => {
    return this.prisma.cryptoPayment.updateMany({
      where: { teamId, status: CryptoPaymentStatus.waiting },
      data: { status: CryptoPaymentStatus.expired },
    });
  };

  expireWaitingByTeamIdInTx = async (tx: Prisma.TransactionClient, teamId: string) => {
    return tx.cryptoPayment.updateMany({
      where: { teamId, status: CryptoPaymentStatus.waiting },
      data: { status: CryptoPaymentStatus.expired },
    });
  };

  createInTx = async (tx: Prisma.TransactionClient, data: CreateCryptoPaymentData) => {
    const team = await tx.team.findUnique({
      where: { id: data.teamId },
      select: { campaignId: true },
    });
    return tx.cryptoPayment.create({
      data: {
        teamId: data.teamId,
        campaignId: team?.campaignId ?? null,
        amount: data.amount.toDecimalPlaces(8),
        providerPaymentId: data.providerPaymentId ?? null,
        walletAddress: data.walletAddress ?? null,
        invoiceUrl: data.invoiceUrl ?? null,
        initiatedByName: data.initiatedByName ?? null,
        status: CryptoPaymentStatus.waiting,
      },
    });
  };

  findPendingByTeamId = async (teamId: string) => {
    return this.prisma.cryptoPayment.findFirst({
      where: {
        teamId,
        status: {
          notIn: [
            CryptoPaymentStatus.finished,
            CryptoPaymentStatus.failed,
            CryptoPaymentStatus.expired,
          ],
        },
      },
      orderBy: { createdAt: "desc" },
    });
  };
}
