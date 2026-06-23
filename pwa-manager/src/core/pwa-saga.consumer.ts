import { Controller, Logger } from '@nestjs/common';
import { MessagePattern, Payload } from '@nestjs/microservices';
import { PwaSagaOrchestrator, SagaEvents } from './pwa-saga.orchestrator';

@Controller()
export class PwaSagaConsumer {
  private readonly logger = new Logger(PwaSagaConsumer.name);

  constructor(private readonly sagaOrchestrator: PwaSagaOrchestrator) {}

  @MessagePattern(SagaEvents.DOMAIN_BOUND)
  async handleDomainBound(@Payload() data: { pwaId: string; domainId: string }) {
    this.logger.log(`Received domain bound event for PWA: ${data.pwaId}`);
    return this.sagaOrchestrator.handleDomainBound(data);
  }

  @MessagePattern(SagaEvents.DOMAIN_BIND_FAILED)
  async handleDomainBindFailed(@Payload() data: { pwaId: string; reason: string }) {
    this.logger.log(`Received domain bind failed event for PWA: ${data.pwaId}`);
    return this.sagaOrchestrator.handleDomainBindFailed(data);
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
