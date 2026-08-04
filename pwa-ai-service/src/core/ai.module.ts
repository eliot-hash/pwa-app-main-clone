import { Module } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import Redis from "ioredis";
import { AdapterRegistry } from "./registry/adapter-registry";
import { CapabilityRouter } from "./routing/router";
import { ARTIFACT_STORE, TaskService } from "./dispatch/task.service";
import {
  TASK_REPOSITORY,
  InMemoryTaskRepository,
} from "./dispatch/task.repository";
import { PrismaTaskRepository } from "./dispatch/prisma-task.repository";
import { InlineExecutor } from "./dispatch/inline-executor";
import { InMemoryArtifactStore } from "./artifacts/artifact.store";
import { JOB_QUEUE, BullJobQueue } from "./queue/job-queue.port";
import {
  CapabilityWorkerHost,
  PROVIDER_LIMITS,
  QUOTA_BUCKET,
  REDIS_CONNECTION,
} from "./queue/capability.worker";
import { MultiDimBucket } from "./quota/multi-bucket";
import { LoggingUsageRecorder, USAGE_RECORDER } from "./billing/usage.recorder";
import { AxiosHttpPort } from "./http/http.port";
import { AiController } from "./ai.controller";
import { GeminiImageAdapter } from "../providers/gemini/gemini-image.adapter";
import { GeminiVisionAdapter } from "../providers/gemini/gemini-vision.adapter";
import { OpenAiTextAdapter } from "../providers/openai/openai-text.adapter";
import { DeeplTranslateAdapter } from "../providers/deepl/deepl-translate.adapter";
import { N8nCommentsAdapter } from "../providers/n8n/n8n-comments.adapter";
import { MediaService } from "../modules/media/media.service";
import { LocalizationService } from "../modules/localization/localization.service";
import { CommentsService } from "../modules/comments/comments.service";
import { VisionService } from "../modules/vision/vision.service";

/**
 * Єдине місце, де providers/* зустрічаються з core/* (composition root).
 * Модулі (media, localization) бачать лише TaskService і контракти.
 */
@Module({
  controllers: [AiController],
  providers: [
    CapabilityRouter,
    TaskService,
    InlineExecutor,
    MediaService,
    LocalizationService,
    CommentsService,
    VisionService,
    CapabilityWorkerHost,
    { provide: USAGE_RECORDER, useClass: LoggingUsageRecorder },
    {
      provide: TASK_REPOSITORY,
      inject: [ConfigService],
      useFactory: (config: ConfigService) =>
        config.get("AI_TASKS_IN_MEMORY") === "true"
          ? new InMemoryTaskRepository()
          : new PrismaTaskRepository(),
    },
    // FS/S3-сховище — наступна ітерація; контракт вже зафіксований портом
    { provide: ARTIFACT_STORE, useClass: InMemoryArtifactStore },
    {
      provide: REDIS_CONNECTION,
      inject: [ConfigService],
      useFactory: (config: ConfigService) =>
        new Redis({
          host: config.get("REDIS_HOST", "localhost"),
          port: config.get<number>("REDIS_PORT", 6379),
          password: config.get("REDIS_PASSWORD"),
          // Redis — сховище стану черг, не кеш (розділ 5)
          maxRetriesPerRequest: null,
          lazyConnect: true,
        }),
    },
    {
      provide: JOB_QUEUE,
      inject: [REDIS_CONNECTION],
      useFactory: (redis: Redis) => new BullJobQueue(redis),
    },
    {
      provide: QUOTA_BUCKET,
      inject: [REDIS_CONNECTION],
      useFactory: (redis: Redis) => new MultiDimBucket(redis),
    },
    {
      // ліміти квот провайдерів — конфіг деплою, не код
      provide: PROVIDER_LIMITS,
      inject: [ConfigService],
      useFactory: (config: ConfigService) =>
        JSON.parse(config.get("AI_PROVIDER_LIMITS", "{}")),
    },
    {
      provide: AdapterRegistry,
      inject: [ConfigService, ARTIFACT_STORE],
      useFactory: (config: ConfigService, artifacts: InMemoryArtifactStore) => {
        const registry = new AdapterRegistry();
        const http = new AxiosHttpPort();
        registry.register(
          new GeminiImageAdapter(
            http,
            artifacts,
            config.get("GEMINI_API_KEY", ""),
          ),
        );
        registry.register(
          new GeminiVisionAdapter(http, config.get("GEMINI_API_KEY", "")),
        );
        registry.register(
          new OpenAiTextAdapter(http, config.get("OPENAI_API_KEY", "")),
        );
        registry.register(
          new DeeplTranslateAdapter(http, config.get("DEEPL_API_KEY", "")),
        );
        registry.register(
          new N8nCommentsAdapter(
            http,
            config.get(
              "N8N_COMMENTS_WEBHOOK_URL",
              "https://s2.n8nbeton.online/webhook/039224f3-437a-478a-939f-6937af6911d7",
            ),
          ),
        );
        return registry;
      },
    },
  ],
  exports: [TaskService, CapabilityWorkerHost],
})
export class AiModule {}
