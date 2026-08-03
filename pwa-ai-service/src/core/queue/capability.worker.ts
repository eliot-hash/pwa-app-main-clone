import {
  Inject,
  Injectable,
  Logger,
  OnApplicationShutdown,
  Optional,
} from "@nestjs/common";
import { DelayedError, Job, UnrecoverableError, Worker } from "bullmq";
import Redis from "ioredis";
import {
  AiJobData,
  CAPABILITY_IDS,
  ImageGenerateOutput,
  RateLimitError,
  Sla,
  TextGenerateOutput,
  Usage,
} from "../contracts";
import { ArtifactStore } from "../artifacts/artifact.store";
import { AdapterRegistry } from "../registry/adapter-registry";
import { ARTIFACT_STORE, TaskService } from "../dispatch/task.service";
import { TASK_REPOSITORY, TaskRepository } from "../dispatch/task.repository";
import { USAGE_RECORDER, UsageRecorder } from "../billing/usage.recorder";
import {
  BucketLimits,
  MultiDimBucket,
  estimateTokens,
} from "../quota/multi-bucket";
import {
  jitteredBackoffMs,
  nextPacificMidnightMs,
  rateLimitDelayMs,
  toAiError,
} from "./error-classification";
import { queueNameFor } from "./queue-names";

export const QUOTA_BUCKET = Symbol("QUOTA_BUCKET");
export const REDIS_CONNECTION = Symbol("REDIS_CONNECTION");
export const PROVIDER_LIMITS = Symbol("PROVIDER_LIMITS");

/**
 * lockDuration 90 с + extendLock на heartbeat (розділ 5): дефолтні 30 с
 * менші за тривалість виклику — джоб вважався б застряглим і віддавався
 * другому воркеру → подвійна оплата.
 */
const LOCK_MS = 90_000;

const SLA_CONCURRENCY: Record<Sla, number> = {
  interactive: 8,
  standard: 4,
  bulk: 2,
};

@Injectable()
export class CapabilityWorkerHost implements OnApplicationShutdown {
  private readonly logger = new Logger(CapabilityWorkerHost.name);
  private readonly workers: Worker[] = [];

  constructor(
    private readonly registry: AdapterRegistry,
    private readonly taskService: TaskService,
    @Inject(TASK_REPOSITORY) private readonly tasks: TaskRepository,
    @Inject(ARTIFACT_STORE) private readonly artifacts: ArtifactStore,
    @Inject(USAGE_RECORDER) private readonly usage: UsageRecorder,
    @Optional() @Inject(QUOTA_BUCKET) private readonly bucket?: MultiDimBucket,
    @Optional() @Inject(REDIS_CONNECTION) private readonly redis?: Redis,
    @Optional()
    @Inject(PROVIDER_LIMITS)
    private readonly providerLimits: Record<string, BucketLimits> = {},
  ) {}

  /** Окремий набір воркерів per (провайдер × capability × SLA) — ADR-10/11. */
  start(): void {
    if (!this.redis) {
      this.logger.warn("no redis connection — workers not started");
      return;
    }
    for (const adapter of CAPABILITY_IDS.flatMap((id) =>
      this.registry.byCapability(id),
    )) {
      for (const sla of ["interactive", "standard", "bulk"] as Sla[]) {
        const queueName = queueNameFor(adapter.key, adapter.capabilityId, sla);
        const worker: Worker<AiJobData> = new Worker<AiJobData>(
          queueName,
          (job, token) => this.process(worker, job, token),
          {
            connection: this.redis,
            concurrency: SLA_CONCURRENCY[sla],
            lockDuration: LOCK_MS,
            settings: {
              backoffStrategy: (attemptsMade: number) =>
                jitteredBackoffMs(attemptsMade),
            },
          },
        );
        this.workers.push(worker);
      }
    }
    this.logger.log(`started ${this.workers.length} workers`);
  }

  private async process(
    worker: Worker,
    job: Job<AiJobData>,
    token?: string,
  ): Promise<void> {
    const {
      taskId,
      tenantId,
      capability,
      adapterKey,
      sla,
      attemptNo,
      inputRef,
    } = job.data;
    const adapter = this.registry.get(adapterKey, capability);
    const provider = adapterKey.split("/")[0];

    // живий воркер продовжує лок; завислий — ні, і джоб чесно віддається іншому
    const heartbeat = setInterval(() => {
      if (token) job.extendLock(token, LOCK_MS).catch(() => undefined);
    }, LOCK_MS / 3);

    const abort = new AbortController();
    let lastReported: Partial<Usage> = {};
    let reservedTokens = 0;

    try {
      const input = await this.artifacts.getJson<any>(inputRef);

      // резерв в усіх вимірах одразу; вихід — верхньою межею maxOutputTokens
      if (this.bucket) {
        const limits = this.providerLimits[provider];
        if (limits) {
          reservedTokens =
            estimateTokens(JSON.stringify(input)) +
            (input.maxOutputTokens ?? 1024);
          const res = await this.bucket.reserve(
            provider,
            limits,
            reservedTokens,
          );
          if (!res.ok) {
            throw new RateLimitError(
              res.dimension === "rpd" ? "day" : "minute",
              res.retryAfterMs,
              `local bucket exhausted: ${res.dimension}`,
            );
          }
        }
      }

      await this.tasks.addAttempt(taskId, {
        no: attemptNo,
        adapterKey,
        model: adapter.model,
        status: "running",
        costUsd: 0,
        tokensIn: 0,
        tokensOut: 0,
        startedAt: new Date(),
      });

      const output = await adapter.execute(input, {
        taskId,
        tenantId,
        attemptNo,
        signal: abort.signal,
        reportUsage: (u) => (lastReported = { ...lastReported, ...u }),
      });

      const usage: Usage = output.usage;
      if (this.bucket && reservedTokens > 0) {
        await this.bucket.release(
          provider,
          reservedTokens,
          usage.tokensIn + usage.tokensOut,
        );
      }

      await this.usage.record({
        ...usage,
        tenantId,
        taskId,
        attemptNo,
        capability,
        provider,
        model: adapter.model,
        sla,
        estimated: false,
      });
      await this.tasks.finishAttempt(taskId, attemptNo, {
        status: "succeeded",
        costUsd: usage.costUsd,
        tokensIn: usage.tokensIn,
        tokensOut: usage.tokensOut,
      });

      const resultRef = await this.resultRefOf(capability, output);
      await this.taskService.complete(taskId, resultRef);
    } catch (raw) {
      const err = toAiError(raw);

      // пастка обліку: при обриві токени вже витрачені — списуємо оцінку
      if (
        lastReported.tokensIn ||
        lastReported.tokensOut ||
        lastReported.costUsd
      ) {
        await this.usage.record({
          tokensIn: lastReported.tokensIn ?? 0,
          tokensOut: lastReported.tokensOut ?? 0,
          cachedTokens: lastReported.cachedTokens ?? 0,
          reasoningTokens: lastReported.reasoningTokens ?? 0,
          units: lastReported.units ?? 0,
          costUsd: lastReported.costUsd ?? 0,
          tenantId,
          taskId,
          attemptNo,
          capability,
          provider,
          model: adapter.model,
          sla,
          estimated: true,
        });
      }

      if (err instanceof RateLimitError && err.scope === "minute") {
        // не витрачає attempts: пригальмовуємо чергу і повертаємо джоб
        await worker.rateLimit(rateLimitDelayMs(err));
        throw Worker.RateLimitError();
      }

      if (err instanceof RateLimitError && err.scope === "day") {
        // бекоф не допоможе — чекаємо скидання RPD з джитером
        await job.moveToDelayed(nextPacificMidnightMs(), token);
        throw new DelayedError();
      }

      await this.tasks
        .finishAttempt(taskId, attemptNo, {
          status: "failed",
          errorCode: err.code,
          errorMessage: err.message,
        })
        .catch(() => undefined);

      const attemptsAllowed = job.opts.attempts ?? 1;
      const isFinal = !err.retryable || job.attemptsMade + 1 >= attemptsAllowed;
      if (isFinal) {
        // спроба вичерпана: fallback-ланцюг або чесна відмова — вирішує dispatch
        await this.taskService.advance(taskId, err);
        throw new UnrecoverableError(err.message);
      }
      throw err;
    } finally {
      clearInterval(heartbeat);
      abort.abort();
    }
  }

  private async resultRefOf(capability: string, output: any): Promise<string> {
    // image.generate вже нормалізував артефакт у сховище — ref готовий
    if (capability === "image.generate") {
      return (output as ImageGenerateOutput).artifact.ref;
    }
    return this.artifacts.putJson(
      capability === "text.generate"
        ? { text: (output as TextGenerateOutput).text }
        : output,
    );
  }

  async onApplicationShutdown(): Promise<void> {
    await Promise.all(this.workers.map((w) => w.close()));
  }
}
