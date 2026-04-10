import { Controller, Inject, Logger } from '@nestjs/common';
import { ClientKafka, MessagePattern, Payload } from '@nestjs/microservices';
import { DomainManagerService } from './domain-manager.service';
import { PurchaseDomainDto } from '../../../pwa-shared/src';
import { lastValueFrom } from 'rxjs';

export enum SagaEvents {
  DOMAIN_PURCHASE_REQUESTED = 'domain.purchase.requested',
  DOMAIN_PURCHASED = 'domain.purchased',
  DOMAIN_PURCHASE_FAILED = 'domain.purchase.failed',
}

@Controller()
export class DomainSagaConsumer {
  private readonly logger = new Logger(DomainSagaConsumer.name);

  constructor(
    private readonly domainService: DomainManagerService,
    @Inject('SAGA_KAFKA_CLIENT') private readonly kafkaClient: ClientKafka,
  ) {}

  @MessagePattern(SagaEvents.DOMAIN_PURCHASE_REQUESTED)
  async handlePurchaseRequest(@Payload() data: PurchaseDomainDto & { pwaId: string, ownerId: string }) {
    this.logger.log(`Received domain purchase request for PWA: ${data.pwaId}`);

    try {
      const domain = await this.domainService.purchaseDomain(data, data.ownerId);

      if (!domain) {
        throw new Error('Domain not found after purchase');
      }

      this.logger.debug(`[Kafka] → emit "${SagaEvents.DOMAIN_PURCHASED}" for PWA: ${data.pwaId}`);
      await lastValueFrom(this.kafkaClient.emit(SagaEvents.DOMAIN_PURCHASED, {
        pwaId: data.pwaId,
        domainId: domain.id,
      }));
      this.logger.debug(`[Kafka] ✓ delivered "${SagaEvents.DOMAIN_PURCHASED}"`);
    } catch (error: any) {
      this.logger.error(`Domain purchase failed for PWA: ${data.pwaId}`, error);

      await lastValueFrom(this.kafkaClient.emit(SagaEvents.DOMAIN_PURCHASE_FAILED, {
        pwaId: data.pwaId,
        reason: error.message || 'Unknown error',
      }));
    }
  }
}
