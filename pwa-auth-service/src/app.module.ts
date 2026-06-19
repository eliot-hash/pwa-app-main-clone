import { Module } from "@nestjs/common";
import { APP_INTERCEPTOR } from "@nestjs/core";
import { AuthServiceModule } from "./core/auth-service.module";
import { AuditInterceptor, AuditLogKafkaModule } from "../../pwa-shared/src";

@Module({
  imports: [AuthServiceModule, AuditLogKafkaModule.register("pwa-auth-service")],
  providers: [{ provide: APP_INTERCEPTOR, useClass: AuditInterceptor }],
})
export class AppModule {}
