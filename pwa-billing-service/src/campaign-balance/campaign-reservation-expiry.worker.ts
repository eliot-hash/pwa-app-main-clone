import { Injectable, Logger } from "@nestjs/common";
import { Cron, CronExpression } from "@nestjs/schedule";
import { CampaignBalanceRepository } from "./campaign-balance.repository";
import { CampaignBalanceService } from "./campaign-balance.service";

@Injectable()
export class CampaignReservationExpiryWorker {
  private readonly logger = new Logger(CampaignReservationExpiryWorker.name);

  constructor(
    private readonly repo: CampaignBalanceRepository,
    private readonly service: CampaignBalanceService,
  ) {}

  @Cron(CronExpression.EVERY_MINUTE)
  async expireStaleReservations() {
    const stale = await this.repo.findExpiredReservations(30);
    if (stale.length === 0) return;

    this.logger.warn(
      `Expiring ${stale.length} stale campaign domain reservations`,
    );
    for (const reservation of stale) {
      try {
        await this.service.refundDomainCharge(reservation.id);
        this.logger.log(
          `Refunded stale campaign reservation ${reservation.id}`,
        );
      } catch (err) {
        this.logger.error(
          `Failed to refund campaign reservation ${reservation.id}`,
          err,
        );
      }
    }
  }
}
