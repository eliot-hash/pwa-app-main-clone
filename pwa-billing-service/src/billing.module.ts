import { Module } from "@nestjs/common";
import { ConfigModule } from "@nestjs/config";
import { PrismaModule } from "../../pwa-prisma/src";
import { BalanceRepository } from "./balance/balance.repository";
import { BalanceService } from "./balance/balance.service";
import { InstallCostService } from "./install-cost/install-cost.service";
import { AuditService } from "./audit/audit.service";
import { BillingGrpcController } from "./grpc/billing.grpc.controller";

@Module({
  imports: [
    PrismaModule,
    ConfigModule.forRoot({ isGlobal: true }),
  ],
  controllers: [BillingGrpcController],
  providers: [
    BalanceRepository,
    BalanceService,
    InstallCostService,
    AuditService,
  ],
})
export class BillingModule {}
