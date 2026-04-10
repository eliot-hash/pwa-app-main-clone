import { Injectable, Inject, OnModuleInit, Logger } from '@nestjs/common';
import { ClientKafka, MessagePattern, Payload } from '@nestjs/microservices';
import { PwaManagerRepository } from './pwa-manager.repository';
import { PwaAppStatus } from '../../../pwa-shared/src';
import { lastValueFrom } from 'rxjs';

export enum SagaEvents {
  PWA_CREATED = 'pwa.created',
  DOMAIN_PURCHASE_REQUESTED = 'domain.purchase.requested',
  DOMAIN_PURCHASED = 'domain.purchased',
  DOMAIN_PURCHASE_FAILED = 'domain.purchase.failed',
  PWA_BUILD_REQUESTED = 'pwa.build.requested',
  PWA_BUILT = 'pwa.built',
  PWA_BUILD_FAILED = 'pwa.build.failed',
  PWA_DELETE_REQUESTED = 'pwa.delete.requested',
  PWA_DELETED = 'pwa.deleted',
  PWA_DELETE_FAILED = 'pwa.delete-failed',
}

@Injectable()
export class PwaSagaOrchestrator implements OnModuleInit {
  private readonly logger = new Logger(PwaSagaOrchestrator.name);

  constructor(
    @Inject('SAGA_KAFKA_CLIENT') private readonly kafkaClient: ClientKafka,
    private readonly repository: PwaManagerRepository,
  ) {}

  async onModuleInit() {
    await this.kafkaClient.connect();
  }

  private async emit(topic: SagaEvents, payload: object): Promise<void> {
    this.logger.debug(`[Kafka] → emit "${topic}" payload: ${JSON.stringify(payload)}`);
    try {
      await lastValueFrom(this.kafkaClient.emit(topic, payload));
      this.logger.debug(`[Kafka] ✓ delivered "${topic}"`);
    } catch (err: any) {
      this.logger.error(`[Kafka] ✗ failed to deliver "${topic}": ${err.message}`);
      throw err;
    }
  }

  async startPwaCreationSaga(pwaId: string, domainData: any) {
    this.logger.log(`Starting Saga for PWA: ${pwaId}`);
    await this.repository.update(pwaId, { status: PwaAppStatus.DRAFT });

    await this.emit(SagaEvents.DOMAIN_PURCHASE_REQUESTED, {
      pwaId,
      ...domainData,
    });
  }

  async startPwaRebuildSaga(pwaId: string, domain: string, config: any) {
    this.logger.log(`Starting rebuild Saga for PWA: ${pwaId}`);
    await this.emit(SagaEvents.PWA_BUILD_REQUESTED, {
      pwaId,
      domain,
      config,
    });
  }

  async startPwaDeletionSaga(pwaId: string, domainData: { domain: string, domainId?: string }) {
    this.logger.log(`Starting deletion Saga for PWA: ${pwaId}`);
    await this.emit(SagaEvents.PWA_DELETE_REQUESTED, {
      appId: pwaId,
      domain: domainData.domain,
      domainId: domainData.domainId,
    });
  }

  async handleDomainPurchased(data: { pwaId: string; domainId: string }) {
    this.logger.log(`Handling successful domain purchase for PWA: ${data.pwaId}`);
    await this.emit(SagaEvents.PWA_BUILD_REQUESTED, {
      pwaId: data.pwaId,
      domainId: data.domainId,
    });
  }

  async handleDomainPurchaseFailed(data: { pwaId: string; reason: string }) {
    this.logger.error(`Handling failed domain purchase for PWA: ${data.pwaId}: ${data.reason}`);
    await this.repository.update(data.pwaId, { status: PwaAppStatus.DRAFT });
  }

  async handlePwaBuilt(data: { pwaId: string }) {
    this.logger.log(`Handling PWA built successfully: ${data.pwaId}`);
    await this.repository.update(data.pwaId, { status: PwaAppStatus.PUBLISHED });
  }

  async handlePwaBuildFailed(data: { pwaId: string; reason: string }) {
    this.logger.error(`Handling PWA build failure for PWA: ${data.pwaId}: ${data.reason}`);
    const pwa = await this.repository.update(data.pwaId, { status: PwaAppStatus.DRAFT });
    const domainId = pwa.domains?.[0]?.id;
    if (domainId) {
      await this.reactivateDomain(domainId);
    }
  }

  async handlePwaDeleted(data: { appId: string; domainId?: string }) {
    this.logger.log(`Handling PWA deleted successfully: ${data.appId}`);
    if (data.domainId) {
      await this.reactivateDomain(data.domainId);
    }
  }

  async handlePwaDeleteFailed(data: { appId: string; reason: string }) {
    this.logger.error(`Handling PWA deletion failure for PWA: ${data.appId}: ${data.reason}`);
  }

  private async reactivateDomain(domainId: string) {
    this.logger.log(`Reactivating domain: ${domainId}`);
  }
}
