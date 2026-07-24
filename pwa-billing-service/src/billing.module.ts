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
import { OrganizationBalanceRepository } from "./organization-balance/organization-balance.repository";
import { OrganizationBalanceService } from "./organization-balance/organization-balance.service";
import { OrganizationReservationExpiryWorker } from "./organization-balance/organization-reservation-expiry.worker";
import { OrganizationCryptoPaymentRepository } from "./organization-crypto/organization-crypto-payment.repository";
import { OrganizationCryptoPaymentService } from "./organization-crypto/organization-crypto-payment.service";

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
    OrganizationBalanceRepository,
    OrganizationBalanceService,
    OrganizationReservationExpiryWorker,
    OrganizationCryptoPaymentRepository,
    OrganizationCryptoPaymentService,
  ],
})
export class BillingModule {}
