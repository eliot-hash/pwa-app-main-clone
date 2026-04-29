import { Module } from "@nestjs/common";
import { APP_INTERCEPTOR } from "@nestjs/core";
import { PrismaModule } from "../../../pwa-prisma/src";
import { GrpcAuthInterceptor, GrpcAuthModule } from "../../../pwa-shared/src";
import { AnalyticsController } from "./analytics.controller";
import { AnalyticsCoreService } from "./analytics.core.service";
import { AnalyticsRepository } from "./analytics.repository";

@Module({
  imports: [PrismaModule, GrpcAuthModule],
  controllers: [AnalyticsController],
  providers: [
    { provide: APP_INTERCEPTOR, useClass: GrpcAuthInterceptor },
    AnalyticsCoreService,
    AnalyticsRepository,
  ],
})
export class AnalyticsModule {}
