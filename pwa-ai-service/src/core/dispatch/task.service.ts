import { Inject, Injectable, Logger } from "@nestjs/common";
import {
  AiError,
  AiTaskEntity,
  CapabilityId,
  CapabilityInput,
  Sla,
} from "../contracts";
import { ArtifactStore } from "../artifacts/artifact.store";
import { CapabilityRouter } from "../routing/router";
import { JOB_QUEUE, JobQueuePort } from "../queue/job-queue.port";
import { jobIdFor, queueNameFor } from "../queue/queue-names";
import { TASK_REPOSITORY, TaskRepository } from "./task.repository";

export const ARTIFACT_STORE = Symbol("ARTIFACT_STORE");

export interface SubmitRequest<C extends CapabilityId = CapabilityId> {
  capability: C;
  tenantId: string;
  input: CapabilityInput<C>;
  sla: Sla;
  idempotencyKey: string;
}

/**
 * ADR-05: клієнт спілкується з Task; джоби — деталь виконання.
 * submit() ідемпотентний; advance() реалізує fallback-ланцюг — новий джоб
 * у черзі наступного провайдера з тим самим taskId.
 */
@Injectable()
export class TaskService {
  private readonly logger = new Logger(TaskService.name);

  constructor(
    @Inject(TASK_REPOSITORY) private readonly tasks: TaskRepository,
    @Inject(ARTIFACT_STORE) private readonly artifacts: ArtifactStore,
    @Inject(JOB_QUEUE) private readonly queue: JobQueuePort,
    private readonly router: CapabilityRouter,
  ) {}

  async submit<C extends CapabilityId>(
    req: SubmitRequest<C>,
  ): Promise<AiTaskEntity> {
    const chain = this.router.plan(req.capability, req.input);
    const inputRef = await this.artifacts.putJson(req.input);

    const { task, created } = await this.tasks.create({
      tenantId: req.tenantId,
      capability: req.capability,
      sla: req.sla,
      idempotencyKey: req.idempotencyKey,
      inputRef,
      remainingChain: chain,
    });
    // повторний POST повертає той самий task, нового джоба не породжує
    if (!created) return task;

    await this.dispatchNext(task);
    return this.tasks.get(task.id);
  }

  /**
   * Викликається воркером, коли спроба вичерпана (unrecoverable або
   * закінчились ретраї). Вирішує: наступний провайдер чи чесна відмова.
   */
  async advance(taskId: string, error: AiError): Promise<void> {
    const task = await this.tasks.get(taskId);
    if (task.status === "succeeded" || task.status === "failed") return;

    if (error.fallbackable && task.remainingChain.length > 0) {
      this.logger.warn(
        `task ${taskId}: attempt failed (${error.code}), falling back to ${task.remainingChain[0]}`,
      );
      await this.dispatchNext(task);
      return;
    }

    await this.tasks.update(taskId, {
      status: "failed",
      errorCode: error.code,
      errorMessage: error.message,
    });
  }

  async getTask(taskId: string): Promise<AiTaskEntity> {
    return this.tasks.get(taskId);
  }

  async complete(taskId: string, resultRef: string): Promise<void> {
    await this.tasks.update(taskId, { status: "running" });
    await this.tasks.update(taskId, { status: "succeeded", resultRef });
  }

  private async dispatchNext(task: AiTaskEntity): Promise<void> {
    const [adapterKey, ...rest] = task.remainingChain;
    if (!adapterKey)
      throw new Error(`task ${task.id}: dispatch with empty chain`);

    const attemptNo = task.nextAttemptNo;
    await this.tasks.update(task.id, {
      status: "running",
      remainingChain: rest,
      nextAttemptNo: attemptNo + 1,
    });

    await this.queue.enqueue(
      queueNameFor(adapterKey, task.capability, task.sla),
      jobIdFor(task.id, attemptNo),
      {
        taskId: task.id,
        tenantId: task.tenantId,
        capability: task.capability,
        adapterKey,
        sla: task.sla,
        attemptNo,
        inputRef: task.inputRef,
      },
    );
  }
}
