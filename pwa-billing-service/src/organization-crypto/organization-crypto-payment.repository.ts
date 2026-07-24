import { Injectable } from "@nestjs/common";
import { CryptoPaymentStatus, Prisma } from "../../../pwa-prisma/src";
import { PrismaService } from "../../../pwa-prisma/src/prisma.service";
import Decimal from "decimal.js";

export interface CreateOrganizationCryptoPaymentParams {
  orgId: string;
  amount: Decimal;
  providerPaymentId?: string;
  walletAddress?: string;
  invoiceUrl?: string;
  initiatedByName?: string;
}

@Injectable()
export class OrganizationCryptoPaymentRepository {
  constructor(private readonly prisma: PrismaService) {}

  create = async (params: CreateOrganizationCryptoPaymentParams) => {
    return this.prisma.organizationCryptoPayment.create({
      data: {
        orgId: params.orgId,
        amount: params.amount,
        providerPaymentId: params.providerPaymentId,
        walletAddress: params.walletAddress,
        invoiceUrl: params.invoiceUrl,
        initiatedByName: params.initiatedByName,
      },
    });
  };

  findByProviderPaymentId = async (providerPaymentId: string) => {
    return this.prisma.organizationCryptoPayment.findUnique({
      where: { providerPaymentId },
    });
  };

  findPendingByOrganizationId = async (orgId: string) => {
    const TERMINAL_STATUSES: CryptoPaymentStatus[] = [
      CryptoPaymentStatus.finished,
      CryptoPaymentStatus.failed,
      CryptoPaymentStatus.expired,
    ];
    return this.prisma.organizationCryptoPayment.findFirst({
      where: {
        orgId,
        status: { notIn: TERMINAL_STATUSES },
      },
      orderBy: { createdAt: "desc" },
    });
  };

  findById = async (id: string) => {
    return this.prisma.organizationCryptoPayment.findUnique({ where: { id } });
  };

  update = async (
    id: string,
    data: Partial<{
      status: CryptoPaymentStatus;
      confirmedAt: Date;
      providerPaymentId: string;
    }>,
  ) => {
    return this.prisma.organizationCryptoPayment.update({ where: { id }, data });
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
    return tx.organizationCryptoPayment.update({ where: { id }, data });
  };

  prismaClient = () => this.prisma;

  expireWaitingByOrganizationId = async (orgId: string) => {
    return this.prisma.organizationCryptoPayment.updateMany({
      where: { orgId, status: CryptoPaymentStatus.waiting },
      data: { status: CryptoPaymentStatus.expired },
    });
  };

  expireWaitingByOrganizationIdInTx = async (tx: Prisma.TransactionClient, orgId: string) => {
    return tx.organizationCryptoPayment.updateMany({
      where: { orgId, status: CryptoPaymentStatus.waiting },
      data: { status: CryptoPaymentStatus.expired },
    });
  };

  createInTx = async (tx: Prisma.TransactionClient, params: CreateOrganizationCryptoPaymentParams) => {
    return tx.organizationCryptoPayment.create({
      data: {
        orgId: params.orgId,
        amount: params.amount,
        providerPaymentId: params.providerPaymentId,
        walletAddress: params.walletAddress,
        invoiceUrl: params.invoiceUrl,
        initiatedByName: params.initiatedByName,
      },
    });
  };
}
