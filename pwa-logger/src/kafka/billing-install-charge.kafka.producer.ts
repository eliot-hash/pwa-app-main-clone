import { Inject, Injectable, Logger, OnModuleInit } from "@nestjs/common";
import { ClientKafka } from "@nestjs/microservices";
import { lastValueFrom } from "rxjs";
import {
  BILLING_INSTALL_CHARGE_TOPIC,
  BillingInstallChargePayload,
} from "../../../pwa-shared/src";

@Injectable()
export class BillingInstallChargeKafkaProducer implements OnModuleInit {
  private readonly logger = new Logger(BillingInstallChargeKafkaProducer.name);

  constructor(
    @Inject("BILLING_KAFKA_CLIENT")
    private readonly client: ClientKafka,
  ) {}

  async onModuleInit() {
    await this.client.connect();
  }

  async emitInstallCharge(payload: BillingInstallChargePayload): Promise<void> {
    this.logger.debug({
      tag: "billing.install.charge:emit",
      topic: BILLING_INSTALL_CHARGE_TOPIC,
      payload,
    });
    await lastValueFrom(
      this.client.emit(BILLING_INSTALL_CHARGE_TOPIC, payload),
    );
  }
}
