import { Module } from "@nestjs/common";
import { ConfigModule } from "@nestjs/config";
import { PrismaModule } from "../../pwa-prisma/src";
import { BalanceRepository } from "./balance/balance.repository";
import { BalanceService } from "./balance/balance.service";
import { InstallCostService } from "./install-cost/install-cost.service";
import { AuditService } from "./audit/audit.service";
import { BillingGrpcController } from "./grpc/billing.grpc.controller";
import { NowPaymentsService } from "./crypto/nowpayments.service";
import { CryptoPaymentRepository } from "./crypto/crypto-payment.repository";
import { CryptoPaymentService } from "./crypto/crypto-payment.service";
import { InstallChargeConsumer } from "./install/install-charge.consumer";

@Module({
  imports: [
    PrismaModule,
    ConfigModule.forRoot({ isGlobal: true }),
  ],
  controllers: [BillingGrpcController, InstallChargeConsumer],
  providers: [
    BalanceRepository,
    BalanceService,
    InstallCostService,
    AuditService,
    NowPaymentsService,
    CryptoPaymentRepository,
    CryptoPaymentService,
  ],
})
export class BillingModule {}
