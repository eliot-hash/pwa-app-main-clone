import { Injectable, Logger } from "@nestjs/common";
import { Cron, CronExpression } from "@nestjs/schedule";
import { BalanceRepository } from "./balance.repository";
import { BalanceService } from "./balance.service";

const RESERVATION_EXPIRY_MINUTES = 30;

@Injectable()
export class ReservationExpiryWorker {
  private readonly logger = new Logger(ReservationExpiryWorker.name);

  constructor(
    private readonly repo: BalanceRepository,
    private readonly balanceService: BalanceService,
  ) {}

  @Cron(CronExpression.EVERY_MINUTE)
  async expireReservations() {
    const expired = await this.repo.findExpiredReservations(RESERVATION_EXPIRY_MINUTES);

    for (const reservation of expired) {
      try {
        await this.balanceService.refundDomainCharge(reservation.id);
        this.logger.log(`Refunded expired reservation ${reservation.id} for team ${reservation.teamId}`);
      } catch (err) {
        this.logger.error(`Failed to refund reservation ${reservation.id}`, err);
      }
    }
  }
}
