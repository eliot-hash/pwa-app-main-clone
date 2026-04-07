import { Controller, Logger } from '@nestjs/common';
import { MessagePattern, Payload } from '@nestjs/microservices';
import { PwaSagaOrchestrator, SagaEvents } from './pwa-saga.orchestrator';

@Controller()
export class PwaSagaConsumer {
  private readonly logger = new Logger(PwaSagaConsumer.name);

  constructor(private readonly sagaOrchestrator: PwaSagaOrchestrator) {}

  @MessagePattern(SagaEvents.DOMAIN_PURCHASED)
  async handleDomainPurchased(@Payload() data: { pwaId: string; domainId: string }) {
    this.logger.log(`Received domain purchased event for PWA: ${data.pwaId}`);
    return this.sagaOrchestrator.handleDomainPurchased(data);
  }

  @MessagePattern(SagaEvents.DOMAIN_PURCHASE_FAILED)
  async handleDomainPurchaseFailed(@Payload() data: { pwaId: string; reason: string }) {
    this.logger.log(`Received domain purchase failed event for PWA: ${data.pwaId}`);
    return this.sagaOrchestrator.handleDomainPurchaseFailed(data);
  }

  @MessagePattern(SagaEvents.PWA_BUILT)
  async handlePwaBuilt(@Payload() data: { pwaId: string }) {
    this.logger.log(`Received PWA built event for PWA: ${data.pwaId}`);
    return this.sagaOrchestrator.handlePwaBuilt(data);
  }

  @MessagePattern(SagaEvents.PWA_BUILD_FAILED)
  async handlePwaBuildFailed(@Payload() data: { pwaId: string; reason: string }) {
    this.logger.log(`Received PWA build failed event for PWA: ${data.pwaId}`);
    return this.sagaOrchestrator.handlePwaBuildFailed(data);
  }

  @MessagePattern(SagaEvents.PWA_DELETED)
  async handlePwaDeleted(@Payload() data: { appId: string; domainId?: string }) {
    this.logger.log(`Received PWA deleted event for PWA: ${data.appId}`);
    return this.sagaOrchestrator.handlePwaDeleted(data);
  }

  @MessagePattern(SagaEvents.PWA_DELETE_FAILED)
  async handlePwaDeleteFailed(@Payload() data: { appId: string; reason: string }) {
    this.logger.log(`Received PWA delete failed event for PWA: ${data.appId}`);
    return this.sagaOrchestrator.handlePwaDeleteFailed(data);
  }
}
