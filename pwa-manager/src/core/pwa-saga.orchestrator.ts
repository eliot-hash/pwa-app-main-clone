import { Injectable, Inject, OnModuleInit, Logger, forwardRef } from '@nestjs/common';
import { ClientKafka } from '@nestjs/microservices';
import { PwaManagerRepository } from './pwa-manager.repository';
import { PwaAppStatus } from '../../../pwa-shared/src';
import { lastValueFrom } from 'rxjs';
import { PwaManagerCoreService } from './pwa-manager.core.service';
import { RouterCacheInvalidator } from './router-cache.invalidator';

export enum SagaEvents {
  PWA_CREATED = 'pwa.created',
  DOMAIN_BIND_REQUESTED = 'domain.bind.requested',
  DOMAIN_BOUND = 'domain.bound',
  DOMAIN_BIND_FAILED = 'domain.bind.failed',
  DOMAIN_UNBIND_REQUESTED = 'domain.unbind.requested',
  PWA_BUILD_REQUESTED = 'pwa.build.requested',
  PWA_BUILD_ACKNOWLEDGED = 'pwa.build.acknowledged',
  PWA_BUILD_CANCEL = 'pwa.build.cancel',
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

  async startPwaRebuildSaga(pwaId: string, domain: string, domainId: string, config: any) {
    this.logger.log(`[SAGA] Starting rebuild Saga for PWA: ${pwaId} domain=${domain} domainId=${domainId}`);
    await this.emit(SagaEvents.PWA_BUILD_REQUESTED, {
      pwaId,
      domain,
      domainId,
      config,
    });
  }

  async handleBuildAcknowledged(data: { pwaId: string; domainId: string }) {
    this.logger.log(`[SAGA] pwa.build.acknowledged → pwaId=${data.pwaId} domainId=${data.domainId}`);

    const app = await this.repository.findOne(data.pwaId);
    if (!app) {
      this.logger.error(`[SAGA] ack: pwa ${data.pwaId} not found — cannot validate`);
      return;
    }

    const currentDomainId = app.domains?.[0]?.id || app.domainId;
    if (currentDomainId !== data.domainId) {
      this.logger.warn(
        `[SAGA] stale build detected: pwa=${data.pwaId} build.domainId=${data.domainId} current.domainId=${currentDomainId} → cancelling`,
      );
      await this.emit(SagaEvents.PWA_BUILD_CANCEL, { pwaId: data.pwaId, domainId: data.domainId });
    } else {
      this.logger.log(`[SAGA] ack validated: pwa=${data.pwaId} domain is current — build proceeds`);
    }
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
      this.logger.error(`[SAGA] domain.bound: pwa ${data.pwaId} not found — cannot trigger build`);
      return;
    }

    const hostname = pwa.domains?.[0]?.hostname;
    if (!hostname) {
      this.logger.error(`[SAGA] domain.bound: pwa ${data.pwaId} has no hostname after bind (domainId=${data.domainId}) — build skipped`);
      return;
    }

    this.logger.log(`[SAGA] domain.bound: resolved hostname=${hostname} for pwa ${data.pwaId} → emitting build`);
    const config = this.coreService.mapToConfig(pwa);

    await this.emit(SagaEvents.PWA_BUILD_REQUESTED, {
      pwaId: data.pwaId,
      domainId: data.domainId,
      domain: hostname,
      config,
    });
  }

  async handleDomainBindFailed(data: { pwaId: string; reason: string }) {
    this.logger.error(`[SAGA] domain.bind.failed → pwaId=${data.pwaId} reason="${data.reason}"`);

    if (process.env.SKIP_SAGA_ROLLBACK === 'true') {
      this.logger.warn(`[SAGA] rollback SKIPPED (SKIP_SAGA_ROLLBACK=true) for pwa ${data.pwaId}`);
      return;
    }

    this.logger.log(`[SAGA] rolling back pwa ${data.pwaId} → status=FAILED`);
    const result = await this.repository.updateStatus(data.pwaId, PwaAppStatus.FAILED);
    if (!result) {
      this.logger.warn(`[SAGA] rollback skipped: pwa ${data.pwaId} not found`);
    } else {
      this.logger.log(`[SAGA] pwa ${data.pwaId} marked FAILED`);
    }
  }

  async handlePwaBuilt(data: { pwaId: string }) {
    this.logger.log(`[SAGA] pwa.built → pwaId=${data.pwaId} → status=PUBLISHED`);

    const result = await this.repository.updateStatus(data.pwaId, PwaAppStatus.PUBLISHED);
    if (!result) {
      this.logger.warn(`[SAGA] pwa.built: status update skipped — pwa ${data.pwaId} not found`);
    } else {
      this.logger.log(`[SAGA] pwa ${data.pwaId} successfully marked PUBLISHED`);
    }
  }

  async handlePwaBuildFailed(data: { pwaId: string; reason: string; domainId?: string }) {
    this.logger.error(`[SAGA] pwa.build.failed → pwaId=${data.pwaId} reason="${data.reason}"`);

    if (process.env.SKIP_SAGA_ROLLBACK === 'true') {
      this.logger.warn(`[SAGA] rollback SKIPPED (SKIP_SAGA_ROLLBACK=true) for pwa ${data.pwaId}`);
      return;
    }

    const pwa = await this.repository.findOne(data.pwaId);
    if (!pwa) {
      this.logger.warn(`[SAGA] build.failed rollback: pwa ${data.pwaId} not found — skipping`);
      return;
    }

    const domainId = pwa.domains?.[0]?.id || data.domainId;
    this.logger.log(`[SAGA] build.failed rollback: pwa ${data.pwaId} → status=FAILED, domainId=${domainId ?? 'none'}`);

    await this.repository.updateStatus(data.pwaId, PwaAppStatus.FAILED);

    if (domainId) {
      this.logger.log(`[SAGA] build.failed: releasing domain ${domainId}`);
      await this.reactivateDomain(domainId);
    } else {
      this.logger.warn(`[SAGA] build.failed: no domainId found for pwa ${data.pwaId} — domain NOT released`);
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
