import {
  AiError,
  ProviderUnavailableError,
  RateLimitError,
} from "../contracts";

/**
 * Розділ 3.2. Усе, що не є AiError (мережевий збій, несподіваний виняток
 * адаптера), вважаємо retryable ProviderUnavailable — консервативний дефолт.
 */
export function toAiError(e: unknown): AiError {
  if (e instanceof AiError) return e;
  const message = e instanceof Error ? e.message : String(e);
  return new ProviderUnavailableError(message);
}

/**
 * Затримка для хвилинного rate limit: RetryInfo провайдера, не власна формула.
 */
export function rateLimitDelayMs(e: RateLimitError): number {
  return e.retryAfterMs ?? 15_000;
}

/**
 * RPD не лікується бекофом — чекаємо скидання опівночі PT. Джитер до 30 хв
 * розмазує thundering herd: без нього всі відкладені джоби прокидаються
 * в одну секунду і зʼїдають RPM за перші хвилини доби.
 */
export function nextPacificMidnightMs(
  now = new Date(),
  jitterMs?: number,
): number {
  const pt = new Date(
    now.toLocaleString("en-US", { timeZone: "America/Los_Angeles" }),
  );
  const secondsIntoDay =
    pt.getHours() * 3600 + pt.getMinutes() * 60 + pt.getSeconds();
  const untilMidnight = (24 * 3600 - secondsIntoDay) * 1000;
  const jitter = jitterMs ?? Math.floor(Math.random() * 30 * 60 * 1000);
  return now.getTime() + untilMidnight + jitter;
}

/** Експонента З ДЖИТЕРОМ для retryable-помилок (custom backoff у воркері). */
export function jitteredBackoffMs(attemptsMade: number): number {
  const base = Math.min(60_000, 1_000 * 2 ** attemptsMade);
  return Math.floor(base / 2 + Math.random() * (base / 2));
}
