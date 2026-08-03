import { AdapterKey, CapabilityId } from "./ids";
import { Usage } from "./io";

/**
 * ADR-06, правило 2: усе, що вміють не всі провайдери, декларується в caps,
 * а не мовчки ігнорується. Роутер не відправить запит адаптеру, чиї caps
 * не покривають опції запиту.
 */
export interface CapabilityFlags {
  /** детермінований seed підтримується і передається провайдеру */
  seed?: boolean;
  /** задекларовані співвідношення сторін; відсутнє в списку → CapabilityUnsupported */
  aspectRatios?: string[];
  /** structured output за json-схемою */
  jsonSchema?: boolean;
  /** нативний глосарій */
  glossary?: boolean;
  maxChars?: number;
  maxOutputTokens?: number;
}

export interface ExecCtx {
  taskId: string;
  tenantId: string;
  attemptNo: number;
  /** кооперативне скасування — адаптер зобовʼязаний реагувати ≤ 2 с */
  signal: AbortSignal;
  /**
   * Пастка обліку (розділ 7): usageMetadata приходить наприкінці стріму.
   * Адаптер репортить оцінку одразу і коригує фактом — при обриві списується
   * оцінка, а не нуль.
   */
  reportUsage(usage: Partial<Usage>): void;
}

/**
 * Одиниця абстракції — capability, не провайдер. Провайдер реалізує НАБІР
 * таких адаптерів. Жодного `execute(type, payload): any` (антипатерн ADR-06).
 */
export interface CapabilityAdapter<TIn, TOut> {
  readonly key: AdapterKey;
  readonly capabilityId: CapabilityId;
  /** конкретна, запінена версія моделі — не аліас, який провайдер може підмінити */
  readonly model: string;
  readonly caps: CapabilityFlags;
  execute(req: TIn, ctx: ExecCtx): Promise<TOut>;
}
