import { Injectable } from "@nestjs/common";
import { CryptoPaymentStatus, Prisma } from "../../../pwa-prisma/src";
import { PrismaService } from "../../../pwa-prisma/src/prisma.service";
import Decimal from "decimal.js";

export interface CreateCampaignCryptoPaymentParams {
  campaignId: string;
  amount: Decimal;
  providerPaymentId?: string;
  walletAddress?: string;
  invoiceUrl?: string;
  initiatedByName?: string;
}

@Injectable()
export class CampaignCryptoPaymentRepository {
  constructor(private readonly prisma: PrismaService) {}

  create = async (params: CreateCampaignCryptoPaymentParams) => {
    return this.prisma.campaignCryptoPayment.create({
      data: {
        campaignId: params.campaignId,
        amount: params.amount,
        providerPaymentId: params.providerPaymentId,
        walletAddress: params.walletAddress,
        invoiceUrl: params.invoiceUrl,
        initiatedByName: params.initiatedByName,
      },
    });
  };

  findByProviderPaymentId = async (providerPaymentId: string) => {
    return this.prisma.campaignCryptoPayment.findUnique({
      where: { providerPaymentId },
    });
  };

  findPendingByCampaignId = async (campaignId: string) => {
    const TERMINAL_STATUSES: CryptoPaymentStatus[] = [
      CryptoPaymentStatus.finished,
      CryptoPaymentStatus.failed,
      CryptoPaymentStatus.expired,
    ];
    return this.prisma.campaignCryptoPayment.findFirst({
      where: {
        campaignId,
        status: { notIn: TERMINAL_STATUSES },
      },
      orderBy: { createdAt: "desc" },
    });
  };

  findById = async (id: string) => {
    return this.prisma.campaignCryptoPayment.findUnique({ where: { id } });
  };

  update = async (
    id: string,
    data: Partial<{
      status: CryptoPaymentStatus;
      confirmedAt: Date;
      providerPaymentId: string;
    }>,
  ) => {
    return this.prisma.campaignCryptoPayment.update({ where: { id }, data });
  };

  updateWithTx = async (
    tx: Prisma.TransactionClient,
    id: string,
    data: Partial<{
      status: CryptoPaymentStatus;
      confirmedAt: Date;
      providerPaymentId: string;
    }>,
  ) => {
    return tx.campaignCryptoPayment.update({ where: { id }, data });
  };

  prismaClient = () => this.prisma;

  expireWaitingByCampaignId = async (campaignId: string) => {
    return this.prisma.campaignCryptoPayment.updateMany({
      where: { campaignId, status: CryptoPaymentStatus.waiting },
      data: { status: CryptoPaymentStatus.expired },
    });
  };

  expireWaitingByCampaignIdInTx = async (tx: Prisma.TransactionClient, campaignId: string) => {
    return tx.campaignCryptoPayment.updateMany({
      where: { campaignId, status: CryptoPaymentStatus.waiting },
      data: { status: CryptoPaymentStatus.expired },
    });
  };

  createInTx = async (tx: Prisma.TransactionClient, params: CreateCampaignCryptoPaymentParams) => {
    return tx.campaignCryptoPayment.create({
      data: {
        campaignId: params.campaignId,
        amount: params.amount,
        providerPaymentId: params.providerPaymentId,
        walletAddress: params.walletAddress,
        invoiceUrl: params.invoiceUrl,
        initiatedByName: params.initiatedByName,
      },
    });
  };
}
