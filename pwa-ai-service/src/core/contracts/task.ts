import { AdapterKey, CapabilityId, Sla } from "./ids";
import { AiErrorCode } from "./errors";

/**
 * ADR-05: Task ≠ Job.
 * Task — довгоживуча сутність у Postgres, ідентичність запиту для клієнта.
 * Job — одна спроба конкретним провайдером у конкретній черзі BullMQ.
 * Ідемпотентність живе ТУТ (unique tenant+idempotencyKey), а не в Redis:
 * fallback створює нові джоби, тож jobId не може бути ключем дедуплікації.
 */

export type TaskStatus = "pending" | "running" | "succeeded" | "failed";

export interface TaskAttempt {
  no: number;
  adapterKey: AdapterKey;
  model: string;
  status: "running" | "succeeded" | "failed";
  errorCode?: AiErrorCode;
  errorMessage?: string;
  costUsd: number;
  tokensIn: number;
  tokensOut: number;
  startedAt: Date;
  finishedAt?: Date;
}

export interface AiTaskEntity {
  id: string;
  tenantId: string;
  capability: CapabilityId;
  sla: Sla;
  idempotencyKey: string;
  status: TaskStatus;
  /** покажчик на вхід у нашому сховищі — тіло НЕ живе в job.data (розділ 5) */
  inputRef: string;
  resultRef?: string;
  errorCode?: AiErrorCode;
  errorMessage?: string;
  /** незатрачений залишок fallback-ланцюга з роутера */
  remainingChain: AdapterKey[];
  /**
   * Персистентний лічильник спроб. Не рахується з attempts[]: attempt-запис
   * створює воркер уже ПІСЛЯ старту джоба, і fallback до цього моменту
   * породив би той самий jobId — BullMQ мовчки дедуплікував би другу спробу.
   */
  nextAttemptNo: number;
  attempts: TaskAttempt[];
  totalCostUsd: number;
  createdAt: Date;
  updatedAt: Date;
}

/** Джоб несе покажчики, не дані: 200k-токенний контекст у Redis = OOM. */
export interface AiJobData {
  taskId: string;
  tenantId: string;
  capability: CapabilityId;
  adapterKey: AdapterKey;
  sla: Sla;
  attemptNo: number;
  inputRef: string;
}
