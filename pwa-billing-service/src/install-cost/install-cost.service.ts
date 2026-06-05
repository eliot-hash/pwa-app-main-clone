import { Injectable } from "@nestjs/common";
import { PrismaService } from "../../../pwa-prisma/src";
import Decimal from "decimal.js";

@Injectable()
export class InstallCostService {
  constructor(private readonly prisma: PrismaService) {}

  getInstallCost = async (): Promise<Decimal> => {
    const config = await this.prisma.installCostConfig.findFirst({
      where: { scopeType: "global", scopeId: null },
    });
    return config ? new Decimal(config.costPerInstall.toString()) : new Decimal(0);
  };
}
