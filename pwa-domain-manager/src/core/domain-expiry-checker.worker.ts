import { Injectable, Logger } from "@nestjs/common";
import { Cron } from "@nestjs/schedule";
import * as dns from "dns/promises";
import { DomainManagerRepository } from "./domain-manager.repository";

@Injectable()
export class DomainExpiryCheckerWorker {
  private readonly logger = new Logger(DomainExpiryCheckerWorker.name);

  constructor(private readonly repository: DomainManagerRepository) {}

  // Runs once a year on January 1st at 02:00
  @Cron("0 2 1 1 *")
  async checkExpiredDomains() {
    this.logger.log("Starting yearly domain expiry check...");

    const domains = await this.repository.findAllCheckable();
    this.logger.log(`Checking ${domains.length} domains`);

    let expiredCount = 0;

    for (const domain of domains) {
      const isExpired = await this.isDomainExpired(domain.hostname);

      if (isExpired) {
        this.logger.warn(
          `Domain ${domain.hostname} is expired or no longer pointing to Cloudflare — marking as expired`,
        );
        await this.repository.markDomainExpired(
          domain.id,
          domain.pwaApp?.id ?? null,
        );
        expiredCount++;
      }
    }

    this.logger.log(
      `Domain expiry check complete. Expired: ${expiredCount}/${domains.length}`,
    );
  }

  private async isDomainExpired(hostname: string): Promise<boolean> {
    try {
      const nsRecords = await dns.resolveNs(hostname);

      // If any nameserver belongs to Cloudflare — domain is still ours
      const hasCloudflare = nsRecords.some((ns) =>
        ns.toLowerCase().includes("cloudflare.com"),
      );

      return !hasCloudflare;
    } catch {
      // ENOTFOUND / ENODATA / SERVFAIL — domain is expired or unreachable
      return true;
    }
  }
}
