import { Injectable, Logger } from "@nestjs/common";
import { Cron } from "@nestjs/schedule";
import { DomainManagerRepository } from "./domain-manager.repository";
import { NamecheapService } from "./namecheap.service";
import { Status } from "../../../pwa-shared/src";

/**
 * Renews domains flagged with autoRenew before they expire.
 *
 * Namecheap's API has no "registrar auto-renew" toggle, so auto-renewal is
 * driven by us: every day we look for domains expiring within the threshold
 * and renew them via namecheap.domains.renew.
 */
@Injectable()
export class DomainAutoRenewWorker {
  private readonly logger = new Logger(DomainAutoRenewWorker.name);

  // Renew domains expiring within this many days ahead.
  private readonly RENEW_WINDOW_DAYS = 14;

  constructor(
    private readonly repository: DomainManagerRepository,
    private readonly namecheapService: NamecheapService,
  ) {}

  // Runs daily at 03:00
  @Cron("0 3 * * *")
  async renewExpiringDomains() {
    const threshold = new Date(
      Date.now() + this.RENEW_WINDOW_DAYS * 24 * 60 * 60 * 1000,
    );

    const domains = await this.repository.findAutoRenewable(threshold);
    if (domains.length === 0) {
      this.logger.log("No domains due for auto-renewal.");
      return;
    }

    this.logger.log(`Auto-renewing ${domains.length} domain(s)...`);

    let renewed = 0;
    for (const domain of domains) {
      try {
        const result = await this.namecheapService.renewDomain(
          domain.hostname,
          1,
        );
        await this.repository.update(domain.id, {
          status: Status.active as any,
          ...(result.expiresAt ? { expiresAt: result.expiresAt } : {}),
        });
        renewed++;
        this.logger.log(
          `Auto-renewed ${domain.hostname}; new expiry: ${result.expiresAt?.toISOString() ?? "unknown"}`,
        );
      } catch (error) {
        this.logger.error(
          `Failed to auto-renew ${domain.hostname}: ${error instanceof Error ? error.message : String(error)}`,
        );
      }
    }

    this.logger.log(`Auto-renewal complete. Renewed: ${renewed}/${domains.length}`);
  }
}
