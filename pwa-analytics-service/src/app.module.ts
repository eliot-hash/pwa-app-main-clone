import { Module } from "@nestjs/common";
import { ConfigModule } from "@nestjs/config";
import { AnalyticsModule } from "./core/analytics.module";

@Module({
  imports: [ConfigModule.forRoot(), AnalyticsModule],
})
export class AppModule {}
