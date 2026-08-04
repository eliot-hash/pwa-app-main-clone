import {
  BadGatewayException,
  Body,
  Controller,
  Get,
  HttpCode,
  HttpException,
  HttpStatus,
  NotFoundException,
  Param,
  Post,
} from "@nestjs/common";
import { AiError, AiTaskEntity } from "./contracts";
import { TaskService } from "./dispatch/task.service";
import { MediaService, MediaPreset } from "../modules/media/media.service";
import { LocalizationService } from "../modules/localization/localization.service";
import { CommentsService } from "../modules/comments/comments.service";
import { VisionService } from "../modules/vision/vision.service";

/**
 * ADR-04: операції довші за ~2 с — async job: 202 + task_id, далі поллінг.
 * Клієнт бачить Task; спроби/джоби/провайдери — приховані деталі (ADR-05).
 */
@Controller("v1")
export class AiController {
  constructor(
    private readonly tasks: TaskService,
    private readonly media: MediaService,
    private readonly localization: LocalizationService,
    private readonly comments: CommentsService,
    private readonly vision: VisionService,
  ) {}

  @Post("media/generate")
  @HttpCode(202)
  async generateMedia(
    @Body() body: { tenantId: string; prompt: string; preset: MediaPreset },
  ) {
    const task = await this.media.generate(body);
    return this.publicView(task);
  }

  @Post("localization/translate")
  @HttpCode(202)
  async translate(
    @Body()
    body: {
      tenantId: string;
      items: { key: string; text: string }[];
      sourceLocale: string;
      targetLocale: string;
      glossaryVersion?: string;
    },
  ) {
    const task = await this.localization.translateBatch(body);
    return this.publicView(task);
  }

  /**
   * ADR-04 sync-режим: переклад набору полів одним запитом, результат — одразу
   * у відповіді (для фронта, без 202/поллінгу). Придатно, бо DeepL швидкий (<2с).
   */
  @Post("localization/translate-sync")
  @HttpCode(200)
  async translateSync(
    @Body()
    body: {
      tenantId: string;
      data: Record<string, string>;
      sourceLocale: string;
      targetLocale: string;
      glossaryVersion?: string;
    },
  ) {
    try {
      return await this.localization.translateSync(body);
    } catch (e) {
      throw this.toHttp(e);
    }
  }

  @Post("comments/generate")
  @HttpCode(202)
  async generateComments(
    @Body()
    body: {
      tenantId: string;
      subject: string;
      locale: string;
      count: number;
      tone?: "positive" | "neutral" | "mixed";
    },
  ) {
    const task = await this.comments.generate(body);
    return this.publicView(task);
  }

  /**
   * ADR-04 sync-режим: інференс лістингу PWA з рекламного банера одним запитом,
   * поля повертаються одразу в тілі (для фронта "AI Create PWA", без 202/поллінгу).
   * Синхронно, бо результат потрібен інтерактивно і Gemini flash вкладається у <15с.
   */
  @Post("vision/extract")
  @HttpCode(200)
  async extractVision(
    @Body()
    body: {
      tenantId: string;
      imageBase64: string;
      mimeType: string;
      locale?: string;
      instruction?: string;
    },
  ) {
    try {
      return await this.vision.extractListing(body);
    } catch (e) {
      throw this.toHttp(e);
    }
  }

  @Get("tasks/:id")
  async getTask(@Param("id") id: string) {
    try {
      return this.publicView(await this.tasks.getTask(id));
    } catch {
      throw new NotFoundException();
    }
  }

  /** Класифікована AiError → відповідний HTTP-статус (sync-шлях). */
  private toHttp(e: unknown): HttpException {
    if (e instanceof HttpException) return e;
    if (e instanceof AiError) {
      switch (e.code) {
        case "RATE_LIMITED":
          return new HttpException(e.message, HttpStatus.TOO_MANY_REQUESTS);
        case "INVALID_INPUT":
        case "CAPABILITY_UNSUPPORTED":
          return new HttpException(e.message, HttpStatus.UNPROCESSABLE_ENTITY);
        case "CONTENT_BLOCKED":
          return new HttpException(e.message, HttpStatus.UNPROCESSABLE_ENTITY);
        case "BUDGET_EXCEEDED":
          return new HttpException(e.message, HttpStatus.PAYMENT_REQUIRED);
        default:
          return new BadGatewayException(e.message);
      }
    }
    return new BadGatewayException("translation failed");
  }

  private publicView(task: AiTaskEntity) {
    return {
      taskId: task.id,
      status: task.status,
      resultRef: task.resultRef,
      errorCode: task.errorCode,
      // attempts/чергу/провайдера навмисно не віддаємо назовні
    };
  }
}
