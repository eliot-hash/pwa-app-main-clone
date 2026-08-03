import { Injectable, Logger } from "@nestjs/common";
import { CapabilityId, Sla, Usage } from "../contracts";

/**
 * Розділ 7: вартість — першокласна метрика. Кожен виклик зобовʼязаний
 * емітити цей запис, включно з обірваними стрімами (оцінка в catch).
 */
export interface UsageRecord extends Usage {
  tenantId: string;
  taskId: string;
  attemptNo: number;
  feature?: string;
  capability: CapabilityId;
  provider: string;
  model: string;
  sla: Sla;
  /** оцінка (обрив до usageMetadata) чи факт від провайдера */
  estimated: boolean;
}

export interface UsageRecorder {
  record(record: UsageRecord): Promise<void>;
}

export const USAGE_RECORDER = Symbol("USAGE_RECORDER");

/** Перша ітерація: структурований лог, який вже можна агрегувати. */
@Injectable()
export class LoggingUsageRecorder implements UsageRecorder {
  private readonly logger = new Logger("ai-usage");

  async record(record: UsageRecord): Promise<void> {
    // ідемпотентність per attempt: taskId+attemptNo — природний ключ дедуплікації
    this.logger.log(JSON.stringify({ kind: "ai.usage", ...record }));
  }
}
