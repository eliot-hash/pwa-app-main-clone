import { Injectable, Inject, OnModuleInit, Logger, forwardRef } from '@nestjs/common';
import { ClientKafka, MessagePattern, Payload } from '@nestjs/microservices';
import { PwaManagerRepository } from './pwa-manager.repository';
import { PwaAppStatus } from '../../../pwa-shared/src';
import { lastValueFrom } from 'rxjs';
import { PwaManagerCoreService } from './pwa-manager.core.service';

export enum SagaEvents {
  PWA_CREATED = 'pwa.created',
  DOMAIN_BIND_REQUESTED = 'domain.bind.requested',
  DOMAIN_BOUND = 'domain.bound',
  DOMAIN_BIND_FAILED = 'domain.bind.failed',
  DOMAIN_UNBIND_REQUESTED = 'domain.unbind.requested',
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
    @Inject(forwardRef(() => PwaManagerCoreService)) private readonly coreService: PwaManagerCoreService,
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

  async startPwaCreationSaga(pwaId: string, domainData: { domainId: string }) {
    this.logger.log(`Starting Saga for PWA: ${pwaId}`);

    await this.emit(SagaEvents.DOMAIN_BIND_REQUESTED, {
      pwaId,
      domainId: domainData.domainId,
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

  async handleDomainBound(data: { pwaId: string; domainId: string }) {
    this.logger.log(`Handling successful domain bind for PWA: ${data.pwaId}`);
    const pwa = await this.repository.findOne(data.pwaId);
    if (!pwa) {
       this.logger.error(`PWA not found for ID: ${data.pwaId} after domain bind`);
       return;
    }
    const hostname = pwa.domains?.[0]?.hostname;
    const config = this.coreService.mapToConfig(pwa);

    await this.emit(SagaEvents.PWA_BUILD_REQUESTED, {
      pwaId: data.pwaId,
      domainId: data.domainId,
      domain: hostname,
      config,
    });
  }

  async handleDomainBindFailed(data: { pwaId: string; reason: string }) {
    this.logger.error(`Handling failed domain bind for PWA: ${data.pwaId}: ${data.reason}. Rolling back PWA creation.`);
    if (process.env.SKIP_SAGA_ROLLBACK === 'true') {
      this.logger.warn(`Rollback SKIPPED (SKIP_SAGA_ROLLBACK=true) for PWA ${data.pwaId}.`);
      return;
    }
    const result = await this.repository.updateStatus(data.pwaId, PwaAppStatus.FAILED);
    if (!result) {
      this.logger.warn(`Rollback for PWA ${data.pwaId} skipped: Record not found.`);
    }
  }

  async handlePwaBuilt(data: { pwaId: string }) {
    this.logger.log(`Handling PWA built successfully: ${data.pwaId}`);
    const result = await this.repository.updateStatus(data.pwaId, PwaAppStatus.PUBLISHED);
    if (!result) {
      this.logger.warn(`Status update for PWA ${data.pwaId} skipped: Record not found.`);
    }
  }

  async handlePwaBuildFailed(data: { pwaId: string; reason: string, domainId?: string }) {
    this.logger.error(`Handling PWA build failure for PWA: ${data.pwaId}: ${data.reason}. Rolling back PWA & Domain.`);
    if (process.env.SKIP_SAGA_ROLLBACK === 'true') {
      this.logger.warn(`Rollback SKIPPED (SKIP_SAGA_ROLLBACK=true) for PWA ${data.pwaId}.`);
      return;
    }

    const pwa = await this.repository.findOne(data.pwaId);
    if (!pwa) {
      this.logger.warn(`Rollback for PWA ${data.pwaId} skipped: Record not found.`);
      return;
    }
    const domainId = pwa?.domains?.[0]?.id || data.domainId;

    // Update the PWA status on build failure
    await this.repository.updateStatus(data.pwaId, PwaAppStatus.FAILED);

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

  async releaseDomain(domainId: string) {
    this.logger.log(`Releasing domain: ${domainId}`);
    await this.emit(SagaEvents.DOMAIN_UNBIND_REQUESTED, { domainId });
  }

  private async reactivateDomain(domainId: string) {
    await this.releaseDomain(domainId);
  }
}
