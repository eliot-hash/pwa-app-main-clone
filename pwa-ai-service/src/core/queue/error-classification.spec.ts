import { ContentBlockedError, ProviderUnavailableError } from "../contracts";
import {
  jitteredBackoffMs,
  nextPacificMidnightMs,
  toAiError,
} from "./error-classification";

describe("error classification", () => {
  it("невідомий виняток стає retryable ProviderUnavailable (консервативний дефолт)", () => {
    const err = toAiError(new Error("socket hang up"));
    expect(err).toBeInstanceOf(ProviderUnavailableError);
    expect(err.retryable).toBe(true);
  });

  it("AiError проходить без перепакування", () => {
    const blocked = new ContentBlockedError("SAFETY");
    expect(toAiError(blocked)).toBe(blocked);
  });

  it("RPD-пробудження — у майбутньому і з джитером, а не рівно опівночі", () => {
    const now = new Date();
    const noJitter = nextPacificMidnightMs(now, 0);
    const withJitter = nextPacificMidnightMs(now, 10 * 60 * 1000);
    expect(noJitter).toBeGreaterThan(now.getTime());
    expect(noJitter - now.getTime()).toBeLessThanOrEqual(24 * 3600 * 1000);
    expect(withJitter - noJitter).toBe(10 * 60 * 1000);
  });

  it("бекоф експоненційний і з джитером, з верхньою межею", () => {
    for (let attempt = 0; attempt < 10; attempt++) {
      const ms = jitteredBackoffMs(attempt);
      expect(ms).toBeGreaterThan(0);
      expect(ms).toBeLessThanOrEqual(60_000);
    }
    // джитер: два виклики не зобовʼязані збігатися (перевіряємо межі, не рівність)
    const cap = Math.min(60_000, 1_000 * 2 ** 3);
    expect(jitteredBackoffMs(3)).toBeGreaterThanOrEqual(cap / 2);
  });
});
