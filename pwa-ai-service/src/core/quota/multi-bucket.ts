import Redis from "ioredis";

/**
 * Розділ 6: багатовимірний токен-бакет. Вбудований лімітер BullMQ рахує
 * джоби, а провайдер лімітує RPM І TPM І RPD незалежно — перевищення
 * будь-якого виміру дає 429. Атомарний Lua-скрипт резервує в усіх вимірах
 * одразу; часткове резервування неможливе.
 */

export interface BucketLimits {
  rpm?: number;
  tpm?: number;
  rpd?: number;
}

export type ReserveResult =
  | { ok: true }
  | { ok: false; dimension: "rpm" | "tpm" | "rpd"; retryAfterMs: number };

const RESERVE_LUA = `
-- KEYS[1..3] = rpm, tpm, rpd counter keys
-- ARGV: rpmLimit, tpmLimit, rpdLimit, tokens, minuteTtlSec, dayTtlSec
local limits = { tonumber(ARGV[1]), tonumber(ARGV[2]), tonumber(ARGV[3]) }
local costs  = { 1, tonumber(ARGV[4]), 1 }
local ttls   = { tonumber(ARGV[5]), tonumber(ARGV[5]), tonumber(ARGV[6]) }

for i = 1, 3 do
  if limits[i] > 0 then
    local current = tonumber(redis.call('GET', KEYS[i]) or '0')
    if current + costs[i] > limits[i] then
      local ttl = redis.call('PTTL', KEYS[i])
      if ttl < 0 then ttl = ttls[i] * 1000 end
      return { i, ttl }
    end
  end
end

for i = 1, 3 do
  if limits[i] > 0 then
    local v = redis.call('INCRBY', KEYS[i], costs[i])
    if v == costs[i] then redis.call('EXPIRE', KEYS[i], ttls[i]) end
  end
end
return { 0, 0 }
`;

export class MultiDimBucket {
  constructor(
    private readonly redis: Redis,
    private readonly prefix = "ai:quota",
  ) {}

  /**
   * Вихідні токени невідомі до відповіді — резервуємо верхню межу
   * (estimatedTokens має включати maxOutputTokens), після факту повертаємо
   * різницю через release().
   */
  async reserve(
    provider: string,
    limits: BucketLimits,
    estimatedTokens: number,
  ): Promise<ReserveResult> {
    const dayTtl = this.secondsToPacificMidnight();
    const raw = (await this.redis.eval(
      RESERVE_LUA,
      3,
      `{${this.prefix}:${provider}}:rpm`,
      `{${this.prefix}:${provider}}:tpm`,
      `{${this.prefix}:${provider}}:rpd`,
      String(limits.rpm ?? 0),
      String(limits.tpm ?? 0),
      String(limits.rpd ?? 0),
      String(Math.max(1, Math.ceil(estimatedTokens))),
      "60",
      String(dayTtl),
    )) as [number, number];

    if (raw[0] === 0) return { ok: true };
    const dims = ["rpm", "tpm", "rpd"] as const;
    return { ok: false, dimension: dims[raw[0] - 1], retryAfterMs: raw[1] };
  }

  /** повернути різницю оцінка − факт, щоб не недовикористовувати TPM удвічі */
  async release(
    provider: string,
    reservedTokens: number,
    actualTokens: number,
  ): Promise<void> {
    const delta = Math.floor(reservedTokens - actualTokens);
    if (delta > 0) {
      await this.redis.decrby(`{${this.prefix}:${provider}}:tpm`, delta);
    }
  }

  /** RPD скидається опівночі PT (розділ 3.1) */
  private secondsToPacificMidnight(now = new Date()): number {
    const pt = new Date(
      now.toLocaleString("en-US", { timeZone: "America/Los_Angeles" }),
    );
    const secondsIntoDay =
      pt.getHours() * 3600 + pt.getMinutes() * 60 + pt.getSeconds();
    return Math.max(60, 24 * 3600 - secondsIntoDay);
  }
}

/**
 * Оцінка вхідних токенів до виклику (розділ 6): символи/4 × 1.2.
 * Корекція фактом приходить з usageMetadata після відповіді.
 */
export function estimateTokens(text: string): number {
  return Math.ceil((text.length / 4) * 1.2);
}
