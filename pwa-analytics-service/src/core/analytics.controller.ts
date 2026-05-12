import { Controller, UseInterceptors } from '@nestjs/common'
import { GrpcMethod, Payload } from '@nestjs/microservices'
import { AnalyticsCoreService } from './analytics.core.service'
import {
  GrpcAuthInterceptor,
  GrpcUser,
  UserPayload,
  ResourceType,
  AccessLevel,
  ScopeType,
} from '@pwa/shared'
import { GlobalSharingInterceptor } from '../../../pwa-shared/src/common/interceptors/global-sharing.interceptor'
import { ScopeInterceptor } from '../../../pwa-shared/src/common/interceptors/scope.interceptor'
import { RequireGlobalAccess } from '../../../pwa-shared/src/common/decorators/access.decorators'
import { AllowedScopes } from '../../../pwa-shared/src/common/decorators/check-scope.decorator'

@Controller()
@UseInterceptors(
  GrpcAuthInterceptor,
  ScopeInterceptor,
  GlobalSharingInterceptor,
)
export class AnalyticsController {
  constructor(private readonly coreService: AnalyticsCoreService) {}

  @GrpcMethod('AnalyticsService', 'GetGlobalAnalytics')
  @AllowedScopes(ScopeType.SYSTEM, ScopeType.CAMPAIGN, ScopeType.TEAM)
  @RequireGlobalAccess(ResourceType.STAT, AccessLevel.View)
  async getGlobalAnalytics(
    @Payload()
    data: {
      from: string
      to: string
      pwaAppId?: string
      campaignId?: string
      teamId?: string
    },
    @GrpcUser() user: UserPayload,
  ) {
    return this.coreService.getGlobalAnalytics(data, user)
  }

  @GrpcMethod('AnalyticsService', 'GetBatchAnalytics')
  @RequireGlobalAccess(ResourceType.STAT, AccessLevel.View)
  async getBatchAnalytics(
    @Payload() data: { appIds: string[]; from?: string; to?: string },
  ) {
    return this.coreService.getBatchAnalytics(data)
  }

  @GrpcMethod('AnalyticsService', 'GetPushAnalytics')
  @RequireGlobalAccess(ResourceType.STAT, AccessLevel.View)
  async getPushAnalytics(
    @Payload() data: { pwaAppId?: string; geo?: string; startDate?: string; endDate?: string },
  ) {
    return this.coreService.getPushAnalytics(data)
  }
}
