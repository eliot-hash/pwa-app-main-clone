import { Injectable, Logger } from "@nestjs/common";
import { Cron, CronExpression } from "@nestjs/schedule";
import { OrganizationBalanceRepository } from "./organization-balance.repository";
import { OrganizationBalanceService } from "./organization-balance.service";

@Injectable()
export class OrganizationReservationExpiryWorker {
  private readonly logger = new Logger(OrganizationReservationExpiryWorker.name);

  constructor(
    private readonly repo: OrganizationBalanceRepository,
    private readonly service: OrganizationBalanceService,
  ) {}

  @Cron(CronExpression.EVERY_MINUTE)
  async expireStaleReservations() {
    const stale = await this.repo.findExpiredReservations(30);
    if (stale.length === 0) return;

    this.logger.warn(
      `Expiring ${stale.length} stale organization domain reservations`,
    );
    for (const reservation of stale) {
      try {
        await this.service.refundDomainCharge(reservation.id);
        this.logger.log(
          `Refunded stale organization reservation ${reservation.id}`,
        );
      } catch (err) {
        this.logger.error(
          `Failed to refund organization reservation ${reservation.id}`,
          err,
        );
      }
    }
  }
}
