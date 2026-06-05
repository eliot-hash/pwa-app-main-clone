import { Module } from "@nestjs/common";
import { ConfigModule } from "@nestjs/config";
import { ScheduleModule } from "@nestjs/schedule";
import { PrismaModule } from "../../pwa-prisma/src";
import { BalanceRepository } from "./balance/balance.repository";
import { BalanceService } from "./balance/balance.service";
import { ReservationExpiryWorker } from "./balance/reservation-expiry.worker";
import { InstallCostService } from "./install-cost/install-cost.service";
import { AuditService } from "./audit/audit.service";
import { BillingGrpcController } from "./grpc/billing.grpc.controller";
import { NowPaymentsService } from "./crypto/nowpayments.service";
import { CryptoPaymentRepository } from "./crypto/crypto-payment.repository";
import { CryptoPaymentService } from "./crypto/crypto-payment.service";
import { InstallChargeConsumer } from "./install/install-charge.consumer";
import { CampaignBalanceRepository } from "./campaign-balance/campaign-balance.repository";
import { CampaignBalanceService } from "./campaign-balance/campaign-balance.service";
import { CampaignReservationExpiryWorker } from "./campaign-balance/campaign-reservation-expiry.worker";
import { CampaignCryptoPaymentRepository } from "./campaign-crypto/campaign-crypto-payment.repository";
import { CampaignCryptoPaymentService } from "./campaign-crypto/campaign-crypto-payment.service";

@Module({
  imports: [
    PrismaModule,
    ConfigModule.forRoot({ isGlobal: true }),
    ScheduleModule.forRoot(),
  ],
  controllers: [BillingGrpcController, InstallChargeConsumer],
  providers: [
    BalanceRepository,
    BalanceService,
    ReservationExpiryWorker,
    InstallCostService,
    AuditService,
    NowPaymentsService,
    CryptoPaymentRepository,
    CryptoPaymentService,
    CampaignBalanceRepository,
    CampaignBalanceService,
    CampaignReservationExpiryWorker,
    CampaignCryptoPaymentRepository,
    CampaignCryptoPaymentService,
  ],
})
export class BillingModule {}
