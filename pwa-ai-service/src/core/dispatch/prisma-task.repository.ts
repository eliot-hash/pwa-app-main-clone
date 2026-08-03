import { Injectable } from "@nestjs/common";
import { PrismaClient } from "@prisma/client";
import { AiTaskEntity, TaskAttempt } from "../contracts";
import { CreateTaskInput, TaskRepository } from "./task.repository";

/**
 * Ідемпотентність — unique(tenant_id, idempotency_key) у Postgres.
 * Гонка двох одночасних POST вирішується constraint-ом, не перевіркою
 * "спершу прочитай": P2002 → повертаємо наявний task.
 *
 * Доступ через `client` нетипізований до прогону `prisma generate` після
 * міграції ai_platform_tasks (клієнт у цьому env перегенеровується окремо).
 */
@Injectable()
export class PrismaTaskRepository implements TaskRepository {
  private prisma = new PrismaClient();
  private get client(): any {
    return this.prisma;
  }

  async create(
    input: CreateTaskInput,
  ): Promise<{ task: AiTaskEntity; created: boolean }> {
    try {
      const row = await this.client.aiTask.create({
        data: {
          tenantId: input.tenantId,
          capability: input.capability,
          sla: input.sla,
          idempotencyKey: input.idempotencyKey,
          inputRef: input.inputRef,
          remainingChain: input.remainingChain,
          status: "pending",
        },
        include: { attempts: true },
      });
      return { task: this.toEntity(row), created: true };
    } catch (e: any) {
      if (e?.code === "P2002") {
        const existing = await this.client.aiTask.findUniqueOrThrow({
          where: {
            tenantId_idempotencyKey: {
              tenantId: input.tenantId,
              idempotencyKey: input.idempotencyKey,
            },
          },
          include: { attempts: true },
        });
        return { task: this.toEntity(existing), created: false };
      }
      throw e;
    }
  }

  async get(id: string): Promise<AiTaskEntity> {
    const row = await this.client.aiTask.findUniqueOrThrow({
      where: { id },
      include: { attempts: { orderBy: { no: "asc" } } },
    });
    return this.toEntity(row);
  }

  async update(
    id: string,
    patch: Partial<AiTaskEntity>,
  ): Promise<AiTaskEntity> {
    const row = await this.client.aiTask.update({
      where: { id },
      data: {
        status: patch.status,
        resultRef: patch.resultRef,
        errorCode: patch.errorCode,
        errorMessage: patch.errorMessage,
        remainingChain: patch.remainingChain,
        totalCostUsd: patch.totalCostUsd,
        nextAttemptNo: patch.nextAttemptNo,
      },
      include: { attempts: true },
    });
    return this.toEntity(row);
  }

  async addAttempt(taskId: string, attempt: TaskAttempt): Promise<void> {
    await this.client.aiTaskAttempt.create({
      data: {
        taskId,
        no: attempt.no,
        adapterKey: attempt.adapterKey,
        model: attempt.model,
        status: attempt.status,
        costUsd: attempt.costUsd,
        tokensIn: attempt.tokensIn,
        tokensOut: attempt.tokensOut,
        startedAt: attempt.startedAt,
      },
    });
  }

  async finishAttempt(
    taskId: string,
    attemptNo: number,
    patch: Partial<TaskAttempt>,
  ): Promise<void> {
    await this.client.aiTaskAttempt.update({
      where: { taskId_no: { taskId, no: attemptNo } },
      data: {
        status: patch.status,
        errorCode: patch.errorCode,
        errorMessage: patch.errorMessage,
        costUsd: patch.costUsd,
        tokensIn: patch.tokensIn,
        tokensOut: patch.tokensOut,
        finishedAt: new Date(),
      },
    });
    if (patch.costUsd) {
      await this.client.aiTask.update({
        where: { id: taskId },
        data: { totalCostUsd: { increment: patch.costUsd } },
      });
    }
  }

  private toEntity(row: any): AiTaskEntity {
    return {
      id: row.id,
      tenantId: row.tenantId,
      capability: row.capability,
      sla: row.sla,
      idempotencyKey: row.idempotencyKey,
      status: row.status,
      inputRef: row.inputRef,
      resultRef: row.resultRef ?? undefined,
      errorCode: row.errorCode ?? undefined,
      errorMessage: row.errorMessage ?? undefined,
      remainingChain: (row.remainingChain as string[]) ?? [],
      nextAttemptNo: row.nextAttemptNo ?? 1,
      totalCostUsd: Number(row.totalCostUsd ?? 0),
      createdAt: row.createdAt,
      updatedAt: row.updatedAt,
      attempts: (row.attempts ?? []).map((a: any) => ({
        no: a.no,
        adapterKey: a.adapterKey,
        model: a.model,
        status: a.status,
        errorCode: a.errorCode ?? undefined,
        errorMessage: a.errorMessage ?? undefined,
        costUsd: Number(a.costUsd ?? 0),
        tokensIn: a.tokensIn,
        tokensOut: a.tokensOut,
        startedAt: a.startedAt,
        finishedAt: a.finishedAt ?? undefined,
      })),
    };
  }
}
