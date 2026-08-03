import { randomUUID } from "crypto";
import {
  AiErrorCode,
  AiTaskEntity,
  CapabilityId,
  Sla,
  TaskAttempt,
} from "../contracts";

export interface CreateTaskInput {
  tenantId: string;
  capability: CapabilityId;
  sla: Sla;
  idempotencyKey: string;
  inputRef: string;
  remainingChain: string[];
}

/**
 * Ідемпотентність живе тут: create() з наявним (tenantId, idempotencyKey)
 * зобовʼязаний повернути наявний task, а не створити другий. У Prisma-
 * реалізації це unique constraint; подвійний POST фізично не породжує
 * другий виклик провайдера.
 */
export interface TaskRepository {
  create(
    input: CreateTaskInput,
  ): Promise<{ task: AiTaskEntity; created: boolean }>;
  get(id: string): Promise<AiTaskEntity>;
  update(
    id: string,
    patch: Partial<
      Pick<
        AiTaskEntity,
        | "status"
        | "resultRef"
        | "errorCode"
        | "errorMessage"
        | "remainingChain"
        | "totalCostUsd"
        | "nextAttemptNo"
      >
    >,
  ): Promise<AiTaskEntity>;
  addAttempt(taskId: string, attempt: TaskAttempt): Promise<void>;
  finishAttempt(
    taskId: string,
    attemptNo: number,
    patch: Partial<
      Pick<
        TaskAttempt,
        | "status"
        | "errorCode"
        | "errorMessage"
        | "costUsd"
        | "tokensIn"
        | "tokensOut"
      >
    >,
  ): Promise<void>;
}

export const TASK_REPOSITORY = Symbol("TASK_REPOSITORY");

export class InMemoryTaskRepository implements TaskRepository {
  private readonly tasks = new Map<string, AiTaskEntity>();

  async create(
    input: CreateTaskInput,
  ): Promise<{ task: AiTaskEntity; created: boolean }> {
    const existing = [...this.tasks.values()].find(
      (t) =>
        t.tenantId === input.tenantId &&
        t.idempotencyKey === input.idempotencyKey,
    );
    if (existing) return { task: existing, created: false };

    const now = new Date();
    const task: AiTaskEntity = {
      id: randomUUID(),
      status: "pending",
      attempts: [],
      nextAttemptNo: 1,
      totalCostUsd: 0,
      createdAt: now,
      updatedAt: now,
      ...input,
    };
    this.tasks.set(task.id, task);
    return { task, created: true };
  }

  async get(id: string): Promise<AiTaskEntity> {
    const task = this.tasks.get(id);
    if (!task) throw new Error(`task not found: ${id}`);
    return task;
  }

  async update(
    id: string,
    patch: Partial<AiTaskEntity>,
  ): Promise<AiTaskEntity> {
    const task = await this.get(id);
    Object.assign(task, patch, { updatedAt: new Date() });
    return task;
  }

  async addAttempt(taskId: string, attempt: TaskAttempt): Promise<void> {
    const task = await this.get(taskId);
    task.attempts.push(attempt);
  }

  async finishAttempt(
    taskId: string,
    attemptNo: number,
    patch: Partial<TaskAttempt> & { errorCode?: AiErrorCode },
  ): Promise<void> {
    const task = await this.get(taskId);
    const attempt = task.attempts.find((a) => a.no === attemptNo);
    if (!attempt)
      throw new Error(`attempt ${attemptNo} not found on task ${taskId}`);
    Object.assign(attempt, patch, { finishedAt: new Date() });
    task.totalCostUsd += patch.costUsd ?? 0;
  }
}
