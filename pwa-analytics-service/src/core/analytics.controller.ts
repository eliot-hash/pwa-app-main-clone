import { Controller, UseInterceptors } from "@nestjs/common";
import { GrpcMethod, Payload } from "@nestjs/microservices";
import { AnalyticsCoreService } from "./analytics.core.service";
import {
  GrpcAuthInterceptor,
  GrpcUser,
  UserPayload,
  ResourceAccessLevel,
  ScopeType,
} from "@pwa/shared";
import { ResourceType } from "../../../pwa-shared/src/types/org/roles/enums/resource.enum";
import { AccessInterceptor } from "../../../pwa-shared/src/common/interceptors/access.interceptor";
import { ScopeInterceptor } from "../../../pwa-shared/src/common/interceptors/scope.interceptor";
import { RequireAccess } from "../../../pwa-shared/src/common/decorators/access.decorator";
import { AllowedScopes } from "../../../pwa-shared/src/common/decorators/check-scope.decorator";

@Controller()
@UseInterceptors(GrpcAuthInterceptor, ScopeInterceptor, AccessInterceptor)
export class AnalyticsController {
  constructor(private readonly coreService: AnalyticsCoreService) {}

  @GrpcMethod("AnalyticsService", "GetGlobalAnalytics")
  @AllowedScopes(ScopeType.SYSTEM, ScopeType.CAMPAIGN, ScopeType.TEAM)
  @RequireAccess(ResourceType.STATISTICS, ResourceAccessLevel.Own)
  async getGlobalAnalytics(
    @Payload()
    data: {
      from: string;
      to: string;
      pwaAppId?: string;
      campaignId?: string;
      teamId?: string;
    },
    @GrpcUser() user: UserPayload,
  ) {
    return this.coreService.getGlobalAnalytics(data, user);
  }

  @GrpcMethod("AnalyticsService", "GetBatchAnalytics")
  @RequireAccess(ResourceType.STATISTICS, ResourceAccessLevel.Own)
  async getBatchAnalytics(
    @Payload() data: { appIds: string[]; from?: string; to?: string },
    @GrpcUser() user: UserPayload,
  ) {
    return this.coreService.getBatchAnalytics(data, user);
  }

  @GrpcMethod("AnalyticsService", "GetPushAnalytics")
  @RequireAccess(ResourceType.STATISTICS, ResourceAccessLevel.Own)
  async getPushAnalytics(
    @Payload()
    data: {
      pwaAppId?: string;
      geo?: string;
      startDate?: string;
      endDate?: string;
    },
  ) {
    return this.coreService.getPushAnalytics(data);
  }
}
