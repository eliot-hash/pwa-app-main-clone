import { createHash } from "crypto";
import { BadRequestException, Injectable } from "@nestjs/common";
import { Sla } from "../../core/contracts";
import { TaskService } from "../../core/dispatch/task.service";

const MAX_COMMENTS_PER_REQUEST = 50;

/** Модуль бачить TaskService і контракти — не n8n (ADR-02). */
@Injectable()
export class CommentsService {
  constructor(private readonly tasks: TaskService) {}

  async generate(params: {
    tenantId: string;
    subject: string;
    locale: string;
    count: number;
    tone?: "positive" | "neutral" | "mixed";
    sla?: Sla;
  }) {
    const subject = params.subject.trim().replace(/\s+/g, " ");
    if (!subject) throw new BadRequestException("subject is empty");
    if (
      !Number.isInteger(params.count) ||
      params.count < 1 ||
      params.count > MAX_COMMENTS_PER_REQUEST
    ) {
      throw new BadRequestException(
        `count must be an integer in [1, ${MAX_COMMENTS_PER_REQUEST}]`,
      );
    }

    // ідемпотентність від нормалізованого входу: той самий запит = той самий task
    const idempotencyKey =
      "comments:" +
      createHash("sha256")
        .update(
          [subject, params.locale, params.count, params.tone ?? "mixed"].join(
            " ",
          ),
        )
        .digest("hex");

    return this.tasks.submit({
      capability: "comments.generate",
      tenantId: params.tenantId,
      sla: params.sla ?? "standard",
      idempotencyKey,
      input: {
        subject,
        locale: params.locale,
        count: params.count,
        tone: params.tone,
      },
    });
  }
}
