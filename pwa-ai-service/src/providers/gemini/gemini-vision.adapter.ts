import {
  CapabilityAdapter,
  CapabilityFlags,
  ContentBlockedError,
  ExecCtx,
  InvalidInputError,
  ProviderUnavailableError,
  RateLimitError,
  VisionExtractInput,
  VisionExtractOutput,
} from "../../core/contracts";
import { HttpPort } from "../../core/http/http.port";

const GEMINI_BASE = "https://generativelanguage.googleapis.com/v1beta";
/**
 * $ за 1M токенів для gemini-2.5-flash (Standard). Вхідні токени включають
 * зображення; вихід — згенерований JSON. Множники режимів (Flex/Batch) — справа
 * черги, синхронний шлях працює у Standard.
 */
const PRICE_IN_PER_1M = 0.3;
const PRICE_OUT_PER_1M = 2.5;

/**
 * image→structured-text через Gemini generateContent з inlineData-частиною і
 * structured output (responseMimeType + responseSchema). Той самий контракт і
 * та сама класифікація помилок, що й у GeminiImageAdapter — постумова інша
 * (нормалізований обʼєкт полів, а не артефакт).
 */
export class GeminiVisionAdapter implements CapabilityAdapter<
  VisionExtractInput,
  VisionExtractOutput
> {
  readonly key = "gemini/vision";
  readonly capabilityId = "vision.extract" as const;
  // запінена мультимодальна версія, не аліас
  readonly model = "gemini-2.5-flash";
  readonly caps: CapabilityFlags = {
    jsonSchema: true,
  };

  constructor(
    private readonly http: HttpPort,
    private readonly apiKey: string,
  ) {}

  async execute(
    req: VisionExtractInput,
    ctx: ExecCtx,
  ): Promise<VisionExtractOutput> {
    // битий вхід не лікується повтором — валимо ДО виклику провайдера
    if (!req.imageBase64 || !req.mimeType) {
      throw new InvalidInputError("imageBase64 and mimeType are required");
    }
    if (!req.jsonSchema || typeof req.jsonSchema !== "object") {
      throw new InvalidInputError("jsonSchema is required");
    }

    const instruction =
      req.instruction ??
      "Analyse this advertising banner/creative and infer a plausible app-store " +
        "listing from it. Return ONLY fields defined by the provided schema.";
    const localeHint = req.locale
      ? ` Write all generated text in locale "${req.locale}".`
      : "";

    const res = await this.http.post(
      `${GEMINI_BASE}/models/${this.model}:generateContent`,
      {
        contents: [
          {
            parts: [
              {
                inlineData: {
                  mimeType: req.mimeType,
                  data: req.imageBase64,
                },
              },
              { text: instruction + localeHint },
            ],
          },
        ],
        generationConfig: {
          responseMimeType: "application/json",
          responseSchema: req.jsonSchema,
        },
      },
      {
        headers: { "x-goog-api-key": this.apiKey },
        signal: ctx.signal,
        timeoutMs: 120_000,
      },
    );

    this.throwOnHttpError(res.status, res.data);

    const candidate = res.data?.candidates?.[0];
    const blockReason = res.data?.promptFeedback?.blockReason;
    if (
      blockReason ||
      candidate?.finishReason === "SAFETY" ||
      candidate?.finishReason === "PROHIBITED_CONTENT"
    ) {
      throw new ContentBlockedError(
        blockReason ?? candidate?.finishReason ?? "SAFETY",
      );
    }

    const text = candidate?.content?.parts?.find(
      (p: any) => typeof p.text === "string",
    )?.text;
    if (typeof text !== "string" || !text.trim()) {
      throw new ProviderUnavailableError("gemini returned no text payload");
    }

    // нормалізація завжди: рядок провайдера → валідний обʼєкт полів
    let fields: Record<string, unknown>;
    try {
      const parsed = JSON.parse(text);
      if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
        throw new Error("not an object");
      }
      fields = parsed as Record<string, unknown>;
    } catch {
      // structured output обіцяв JSON-обʼєкт — його порушення = збій провайдера,
      // а не тихий порожній успіх
      throw new ProviderUnavailableError(
        "gemini returned non-JSON structured output",
      );
    }

    const meta = res.data?.usageMetadata ?? {};
    const tokensIn = meta.promptTokenCount ?? 0;
    const tokensOut = meta.candidatesTokenCount ?? 0;
    const costUsd =
      (tokensIn / 1_000_000) * PRICE_IN_PER_1M +
      (tokensOut / 1_000_000) * PRICE_OUT_PER_1M;
    ctx.reportUsage({ tokensIn, tokensOut, costUsd });

    return {
      fields,
      usage: {
        tokensIn,
        tokensOut,
        cachedTokens: meta.cachedContentTokenCount ?? 0,
        reasoningTokens: 0,
        units: 1,
        costUsd,
      },
    };
  }

  private throwOnHttpError(status: number, data: any): void {
    if (status < 400) return;
    const message: string = data?.error?.message ?? `gemini http ${status}`;
    if (status === 429) {
      const scope = /PerDay|per day/i.test(JSON.stringify(data ?? {}))
        ? "day"
        : "minute";
      const retryInfo = (data?.error?.details ?? []).find((d: any) =>
        String(d["@type"] ?? "").includes("RetryInfo"),
      );
      const retryAfterMs = retryInfo?.retryDelay
        ? Math.round(parseFloat(retryInfo.retryDelay) * 1000)
        : undefined;
      throw new RateLimitError(scope, retryAfterMs, message);
    }
    if (status === 400) throw new InvalidInputError(message);
    throw new ProviderUnavailableError(message);
  }
}
