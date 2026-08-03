import { Module, OnApplicationBootstrap } from "@nestjs/common";
import { ConfigModule, ConfigService } from "@nestjs/config";
import { AiModule } from "./ai.module";
import { CapabilityWorkerHost } from "./queue/capability.worker";

@Module({
  imports: [ConfigModule.forRoot({ isGlobal: true }), AiModule],
})
export class AppModule implements OnApplicationBootstrap {
  constructor(
    private readonly workers: CapabilityWorkerHost,
    private readonly config: ConfigService,
  ) {}

  onApplicationBootstrap(): void {
    // API-нода і воркер-нода — один образ, роль обирається деплоєм (ADR-01)
    if (this.config.get("AI_WORKERS_DISABLED") !== "true") {
      this.workers.start();
    }
  }
}
