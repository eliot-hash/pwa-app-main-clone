import { Controller, Inject, Logger } from '@nestjs/common';
import { ClientKafka, MessagePattern, Payload } from '@nestjs/microservices';
import { DomainManagerService } from './domain-manager.service';
import { PurchaseDomainDto } from '../../../pwa-shared/src';
import { lastValueFrom } from 'rxjs';

export enum SagaEvents {
  DOMAIN_BIND_REQUESTED = 'domain.bind.requested',
  DOMAIN_BOUND = 'domain.bound',
  DOMAIN_BIND_FAILED = 'domain.bind.failed',
  DOMAIN_UNBIND_REQUESTED = 'domain.unbind.requested',
}

@Controller()
export class DomainSagaConsumer {
  private readonly logger = new Logger(DomainSagaConsumer.name);

  constructor(
    private readonly domainService: DomainManagerService,
    @Inject('SAGA_KAFKA_CLIENT') private readonly kafkaClient: ClientKafka,
  ) {}

  @MessagePattern(SagaEvents.DOMAIN_BIND_REQUESTED)
  async handleBindRequest(@Payload() data: { pwaId: string, domainId: string }) {
    this.logger.log(`Received domain bind request for PWA: ${data.pwaId}, Domain: ${data.domainId}`);

    try {
      const domain = await this.domainService.bindDomain(data.domainId, data.pwaId);

      this.logger.debug(`[Kafka] → emit "${SagaEvents.DOMAIN_BOUND}" for PWA: ${data.pwaId}`);
      await lastValueFrom(this.kafkaClient.emit(SagaEvents.DOMAIN_BOUND, {
        pwaId: data.pwaId,
        domainId: domain.id,
      }));
      this.logger.debug(`[Kafka] ✓ delivered "${SagaEvents.DOMAIN_BOUND}"`);
    } catch (error: any) {
      this.logger.error(`Domain bind failed for PWA: ${data.pwaId}`, error);

      await lastValueFrom(this.kafkaClient.emit(SagaEvents.DOMAIN_BIND_FAILED, {
        pwaId: data.pwaId,
        reason: error.message || 'Unknown error',
      }));
    }
  }

  @MessagePattern(SagaEvents.DOMAIN_UNBIND_REQUESTED)
  async handleUnbindRequest(@Payload() data: { domainId: string }) {
    this.logger.log(`Received domain unbind request for Domain: ${data.domainId}`);
    try {
      await this.domainService.unbindDomain(data.domainId);
      this.logger.log(`Domain ${data.domainId} unbound successfully.`);
    } catch (error: any) {
      this.logger.error(`Failed to unbind domain ${data.domainId}`, error);
    }
  }
}
