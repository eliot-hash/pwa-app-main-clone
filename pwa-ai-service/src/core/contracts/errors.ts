/**
 * Класифікація помилок (розділ 3.2 архітектурного ревю).
 * Воркер приймає рішення (ретрай / rate-limit / delay до RPD-скидання /
 * unrecoverable) ВИКЛЮЧНО за типом помилки, ніколи за текстом повідомлення.
 */

export type AiErrorCode =
  | "RATE_LIMITED"
  | "CAPABILITY_UNSUPPORTED"
  | "CONTENT_BLOCKED"
  | "INVALID_INPUT"
  | "BUDGET_EXCEEDED"
  | "PROVIDER_UNAVAILABLE"
  | "CANCELLED";

export abstract class AiError extends Error {
  abstract readonly code: AiErrorCode;
  /** true → має сенс повторити той самий виклик тому ж провайдеру */
  abstract readonly retryable: boolean;
  /** true → має сенс віддати наступному провайдеру з fallback-ланцюга */
  abstract readonly fallbackable: boolean;
}

/** 429 від провайдера або відмова власного бакета. */
export class RateLimitError extends AiError {
  readonly code = "RATE_LIMITED";
  readonly retryable = true;
  readonly fallbackable = true;

  constructor(
    /** 'minute' → worker.rateLimit(); 'day' → moveToDelayed до скидання квоти */
    readonly scope: "minute" | "day",
    /** з RetryInfo провайдера, не з власної формули */
    readonly retryAfterMs?: number,
    message = `rate limited (${scope})`,
  ) {
    super(message);
  }
}

/**
 * Правило 3 принципу L: незнайома опція не ігнорується мовчки.
 * Кидається адаптером, коли запит вимагає те, чого немає в його caps.
 */
export class CapabilityUnsupportedError extends AiError {
  readonly code = "CAPABILITY_UNSUPPORTED";
  readonly retryable = false;
  readonly fallbackable = true;

  constructor(
    readonly option: string,
    message?: string,
  ) {
    super(message ?? `option not supported by adapter: ${option}`);
  }
}

/** Модерація/політика. Ніколи не ретрай і не fallback — політика спільна. */
export class ContentBlockedError extends AiError {
  readonly code = "CONTENT_BLOCKED";
  readonly retryable = false;
  readonly fallbackable = false;

  constructor(readonly reason: string) {
    super(`content blocked: ${reason}`);
  }
}

/** 400 / INVALID_ARGUMENT. Битий вхід не лікується повтором. */
export class InvalidInputError extends AiError {
  readonly code = "INVALID_INPUT";
  readonly retryable = false;
  readonly fallbackable = false;
}

export class BudgetExceededError extends AiError {
  readonly code = "BUDGET_EXCEEDED";
  readonly retryable = false;
  readonly fallbackable = false;

  constructor(readonly tenantId: string) {
    super(`hard budget exceeded for tenant ${tenantId}`);
  }
}

/** 5xx, таймаут, обрив стріму. Ретрай з джитером у межах retry budget. */
export class ProviderUnavailableError extends AiError {
  readonly code = "PROVIDER_UNAVAILABLE";
  readonly retryable = true;
  readonly fallbackable = true;
}

export class CancelledError extends AiError {
  readonly code = "CANCELLED";
  readonly retryable = false;
  readonly fallbackable = false;

  constructor() {
    super("cancelled by caller");
  }
}
