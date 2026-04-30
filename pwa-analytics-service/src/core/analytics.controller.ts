import { Controller, UseInterceptors } from "@nestjs/common";
import { GrpcMethod, Payload } from "@nestjs/microservices";
import { AnalyticsCoreService } from "./analytics.core.service";
import { GrpcAuthInterceptor, GrpcUser, UserPayload } from "@pwa/shared";

@Controller()
@UseInterceptors(GrpcAuthInterceptor)
export class AnalyticsController {
  constructor(private readonly coreService: AnalyticsCoreService) {}

  @GrpcMethod("AnalyticsService", "GetGlobalAnalytics")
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
  async getBatchAnalytics(
    @Payload() data: { appIds: string[]; from?: string; to?: string },
  ) {
    return this.coreService.getBatchAnalytics(data);
  }
}
