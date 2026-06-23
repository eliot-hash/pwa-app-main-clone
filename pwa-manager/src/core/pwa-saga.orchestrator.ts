import { Injectable, Inject, OnModuleInit, Logger } from '@nestjs/common';
import { ClientKafka } from '@nestjs/microservices';
import { PwaManagerRepository } from './pwa-manager.repository';
import { PwaAppStatus } from '../../../pwa-shared/src';
import { lastValueFrom } from 'rxjs';
import { RouterCacheInvalidator } from './router-cache.invalidator';

export enum SagaEvents {
  PWA_CREATED = 'pwa.created',
  DOMAIN_BIND_REQUESTED = 'domain.bind.requested',
  DOMAIN_BOUND = 'domain.bound',
  DOMAIN_BIND_FAILED = 'domain.bind.failed',
  DOMAIN_UNBIND_REQUESTED = 'domain.unbind.requested',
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
    private readonly routerCache: RouterCacheInvalidator,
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

  async startPwaDeletionSaga(pwaId: string, domainData: { domain: string, domainId?: string }) {
    this.logger.log(`Starting deletion Saga for PWA: ${pwaId}`);
    // Instantly drop the shared cache for this hostname so the router stops
    // serving the deleted PWA before the TTL would expire. Self-heals via the
    // router's DB fallback if the deletion is later rolled back.
    await this.routerCache.invalidateHost(domainData.domain);
    await this.emit(SagaEvents.PWA_DELETE_REQUESTED, {
      appId: pwaId,
      domain: domainData.domain,
      domainId: domainData.domainId,
    });
  }

  async handleDomainBound(data: { pwaId: string; domainId: string }) {
    this.logger.log(`[SAGA] domain.bound → pwaId=${data.pwaId} domainId=${data.domainId}`);

    const pwa = await this.repository.findOne(data.pwaId);
    if (!pwa) {
      this.logger.error(`[SAGA] domain.bound: pwa ${data.pwaId} not found — cannot publish`);
      return;
    }

    const hostname = pwa.domains?.[0]?.hostname;
    if (!hostname) {
      this.logger.error(`[SAGA] domain.bound: pwa ${data.pwaId} has no hostname after bind (domainId=${data.domainId})`);
      return;
    }

    // No build step anymore — pwa-router serves the PWA dynamically from the DB.
    // As soon as the domain is bound the PWA is live, so mark it published and
    // refresh the router cache for the hostname.
    const result = await this.repository.updateStatus(data.pwaId, PwaAppStatus.PUBLISHED);
    if (!result) {
      this.logger.warn(`[SAGA] domain.bound: status update skipped — pwa ${data.pwaId} not found`);
      return;
    }

    await this.routerCache.invalidateHost(hostname);
    this.logger.log(`[SAGA] domain.bound: pwa ${data.pwaId} published on ${hostname} (router cache refreshed)`);
  }

  async handleDomainBindFailed(data: { pwaId: string; reason: string }) {
    this.logger.error(`[SAGA] domain.bind.failed → pwaId=${data.pwaId} reason="${data.reason}"`);

    if (process.env.SKIP_SAGA_ROLLBACK === 'true') {
      this.logger.warn(`[SAGA] rollback SKIPPED (SKIP_SAGA_ROLLBACK=true) for pwa ${data.pwaId}`);
      return;
    }

    this.logger.log(`[SAGA] rolling back pwa ${data.pwaId} → status=DRAFT`);
    const result = await this.repository.updateStatus(data.pwaId, PwaAppStatus.DRAFT);
    if (!result) {
      this.logger.warn(`[SAGA] rollback skipped: pwa ${data.pwaId} not found`);
    } else {
      this.logger.log(`[SAGA] pwa ${data.pwaId} reverted to DRAFT`);
    }
  }

  async handlePwaDeleted(data: { appId: string; domainId?: string }) {
    this.logger.log(`[SAGA] pwa.deleted → appId=${data.appId} domainId=${data.domainId ?? 'none'}`);

    if (data.domainId) {
      this.logger.log(`[SAGA] pwa.deleted: releasing domain ${data.domainId}`);
      await this.reactivateDomain(data.domainId);
    } else {
      this.logger.warn(`[SAGA] pwa.deleted: no domainId — domain NOT released for app ${data.appId}`);
    }
  }

  async handlePwaDeleteFailed(data: { appId: string; reason: string }) {
    this.logger.error(`[SAGA] pwa.delete.failed → appId=${data.appId} reason="${data.reason}"`);
  }

  async releaseDomain(domainId: string) {
    this.logger.log(`[SAGA] releasing domain ${domainId} → emitting ${SagaEvents.DOMAIN_UNBIND_REQUESTED}`);
    // Resolve the hostname and drop its shared cache entry so the router stops
    // serving the unbound domain immediately.
    const domain = await this.repository.findDomainById(domainId);
    await this.routerCache.invalidateHost(domain?.hostname);
    await this.emit(SagaEvents.DOMAIN_UNBIND_REQUESTED, { domainId });
  }

  private async reactivateDomain(domainId: string) {
    await this.releaseDomain(domainId);
  }
}
