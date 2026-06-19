import { Controller, Logger } from "@nestjs/common";
import { MessagePattern, Payload } from "@nestjs/microservices";
import { BalanceOperationType } from "../../../pwa-prisma/src";
import {
  BILLING_INSTALL_CHARGE_TOPIC,
  BillingInstallChargePayload,
} from "../../../pwa-shared/src";
import { BalanceService } from "../balance/balance.service";
import { CampaignBalanceService } from "../campaign-balance/campaign-balance.service";
import { InstallCostService } from "../install-cost/install-cost.service";

@Controller()
export class InstallChargeConsumer {
  private readonly logger = new Logger(InstallChargeConsumer.name);

  constructor(
    private readonly balanceService: BalanceService,
    private readonly campaignBalanceService: CampaignBalanceService,
    private readonly installCostService: InstallCostService,
  ) {}

  @MessagePattern(BILLING_INSTALL_CHARGE_TOPIC)
  async handleInstallCharge(@Payload() data: BillingInstallChargePayload): Promise<void> {
    try {
      const cost = await this.installCostService.getInstallCost();

      if (data.teamId) {
        await this.balanceService.debit({
          teamId: data.teamId,
          amount: cost,
          type: BalanceOperationType.install_charge,
          allowNegative: true,
          referenceType: "lead_event_log",
          referenceId: data.leadEventLogId,
        });
        this.logger.log(
          `[${BILLING_INSTALL_CHARGE_TOPIC}] charged team=${data.teamId} amount=${cost} lead=${data.leadEventLogId}`,
        );
      } else {
        // Org-owned PWA (no team) — charge the campaign balance instead.
        await this.campaignBalanceService.debit({
          campaignId: data.campaignId,
          amount: cost,
          type: BalanceOperationType.install_charge,
          allowNegative: true,
          referenceType: "lead_event_log",
          referenceId: data.leadEventLogId,
        });
        this.logger.log(
          `[${BILLING_INSTALL_CHARGE_TOPIC}] charged campaign=${data.campaignId} amount=${cost} lead=${data.leadEventLogId}`,
        );
      }
    } catch (err) {
      this.logger.error(
        `[${BILLING_INSTALL_CHARGE_TOPIC}] failed team=${data.teamId ?? "none"} campaign=${data.campaignId} lead=${data.leadEventLogId}`,
        err,
      );
    }
  }
}
