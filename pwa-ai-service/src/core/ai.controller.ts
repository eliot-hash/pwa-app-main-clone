import {
  Body,
  Controller,
  Get,
  HttpCode,
  NotFoundException,
  Param,
  Post,
} from "@nestjs/common";
import { AiTaskEntity } from "./contracts";
import { TaskService } from "./dispatch/task.service";
import { MediaService, MediaPreset } from "../modules/media/media.service";
import { LocalizationService } from "../modules/localization/localization.service";
import { CommentsService } from "../modules/comments/comments.service";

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

  @Get("tasks/:id")
  async getTask(@Param("id") id: string) {
    try {
      return this.publicView(await this.tasks.getTask(id));
    } catch {
      throw new NotFoundException();
    }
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
