import { AdapterKey, CapabilityId, Sla } from "../contracts";

/**
 * ADR-10: черги нарізаються по провайдеру (ліміти належать йому), ADR-11:
 * класи SLA ізолюються окремими чергами з окремими наборами воркерів.
 * Черга `q:media` була б помилкою — на неї не поставиш circuit breaker.
 */

const CAPABILITY_SUFFIX: Record<CapabilityId, string> = {
  "image.generate": "image",
  "text.generate": "text",
  "text.translate": "translate",
  "comments.generate": "comments",
  // vision.extract ходить лише синхронним шляхом (InlineExecutor), черги не
  // потребує — суфікс тут для повноти мапи CapabilityId
  "vision.extract": "vision",
};

export function providerOf(adapterKey: AdapterKey): string {
  return adapterKey.split("/")[0];
}

/**
 * Сепаратор — крапка, не двокрапка: BullMQ забороняє ":" в імені черги
 * (це його власний роздільник Redis-ключів).
 */
export function queueNameFor(
  adapterKey: AdapterKey,
  capability: CapabilityId,
  sla: Sla,
): string {
  return `q.${providerOf(adapterKey)}.${CAPABILITY_SUFFIX[capability]}.${sla}`;
}

/** jobId дедуплікує СПРОБУ; ідемпотентність задачі живе в Postgres (ADR-05).
 *  Крапка з тієї ж причини: BullMQ забороняє ":" і в custom jobId. */
export function jobIdFor(taskId: string, attemptNo: number): string {
  return `${taskId}.${attemptNo}`;
}
