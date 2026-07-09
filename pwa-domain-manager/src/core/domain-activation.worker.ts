import { Injectable, Logger } from "@nestjs/common";
import { Cron, CronExpression } from "@nestjs/schedule";
import { DomainManagerRepository } from "./domain-manager.repository";
import { Status } from "../../../pwa-shared/src";
import * as dns from "dns/promises";

@Injectable()
export class DomainActivationWorker {
  private readonly logger = new Logger(DomainActivationWorker.name);

  constructor(private readonly repository: DomainManagerRepository) {}

  @Cron(CronExpression.EVERY_MINUTE)
  async checkStagingDomains() {
    this.logger.debug("Checking staging domains for DNS propagation...");

    try {
      const { items: domains } = await this.repository.findAll({
        where: { status: Status.staging as any },
        skip: 0,
        take: 100,
      });

      if (domains.length === 0) {
        return;
      }

      this.logger.log(`Found ${domains.length} domains in staging status.`);

      for (const domain of domains) {
        const isLive = await this.verifyDns(domain.hostname);
        
        if (isLive) {
          // DNS is live. A domain that already has a PWA bound is occupied →
          // mark it `inactive` (occupied); an unbound one is free & live →
          // `active`. Keeps status consistent regardless of whether the PWA was
          // bound before or after DNS propagation.
          const bound = !!(domain as any).pwaAppId;
          const status = bound ? Status.inactive : Status.active;
          this.logger.log(
            `✅ Domain ${domain.hostname} is now live → ${status}${bound ? " (occupied)" : ""}`,
          );
          await this.repository.update(domain.id, { status: status as any });
        } else {
          this.logger.debug(`⏳ Domain ${domain.hostname} is still propagating...`);
        }
      }
    } catch (error) {
      this.logger.error("Error during domain activation check:", error);
    }
  }

  private async verifyDns(hostname: string): Promise<boolean> {
    try {
      const records = await dns.resolve4(hostname);
      return records.length > 0;
    } catch (error) {
      return false;
    }
  }
}
