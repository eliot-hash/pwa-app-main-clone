import { Module } from "@nestjs/common";
import { AnalyticsModule } from "./core/analytics.module";

@Module({
  imports: [AnalyticsModule],
})
export class AppModule {}
