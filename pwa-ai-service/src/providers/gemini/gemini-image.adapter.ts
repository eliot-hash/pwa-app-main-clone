import {
  CapabilityAdapter,
  CapabilityFlags,
  CapabilityUnsupportedError,
  ContentBlockedError,
  ExecCtx,
  ImageGenerateInput,
  ImageGenerateOutput,
  InvalidInputError,
  ProviderUnavailableError,
  RateLimitError,
} from "../../core/contracts";
import { ArtifactStore } from "../../core/artifacts/artifact.store";
import { HttpPort } from "../../core/http/http.port";

const GEMINI_BASE = "https://generativelanguage.googleapis.com/v1beta";
/** $ за зображення (Standard). Flex/Batch — інші множники, це справа режиму черги. */
const PRICE_PER_IMAGE_USD = 0.039;

export class GeminiImageAdapter implements CapabilityAdapter<
  ImageGenerateInput,
  ImageGenerateOutput
> {
  readonly key = "gemini/image";
  readonly capabilityId = "image.generate" as const;
  // запінена версія, не аліас: підміна моделі провайдером = тиха зміна постумов
  readonly model = "gemini-2.5-flash-image-001";
  readonly caps: CapabilityFlags = {
    seed: false,
    aspectRatios: ["1:1", "16:9", "9:16", "4:3", "3:4"],
  };

  constructor(
    private readonly http: HttpPort,
    private readonly artifacts: ArtifactStore,
    private readonly apiKey: string,
  ) {}

  async execute(
    req: ImageGenerateInput,
    ctx: ExecCtx,
  ): Promise<ImageGenerateOutput> {
    // правило 3 принципу L: незнайома опція → помилка ДО витрати грошей
    if (req.aspectRatio && !this.caps.aspectRatios!.includes(req.aspectRatio)) {
      throw new CapabilityUnsupportedError(`aspectRatio=${req.aspectRatio}`);
    }
    if (req.seed !== undefined && !this.caps.seed) {
      throw new CapabilityUnsupportedError("seed");
    }

    ctx.reportUsage({ units: 1, costUsd: PRICE_PER_IMAGE_USD });

    const res = await this.http.post(
      `${GEMINI_BASE}/models/${this.model}:generateContent`,
      {
        contents: [{ parts: [{ text: req.prompt }] }],
        generationConfig: {
          responseModalities: ["IMAGE"],
          ...(req.aspectRatio
            ? { imageConfig: { aspectRatio: req.aspectRatio } }
            : {}),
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

    const inline = candidate?.content?.parts?.find(
      (p: any) => p.inlineData,
    )?.inlineData;
    if (!inline?.data) {
      throw new ProviderUnavailableError("gemini returned no image payload");
    }

    // нормалізація завжди: base64 провайдера → НАШ ref у нашому сховищі
    const artifact = await this.artifacts.putBytes(
      Buffer.from(inline.data, "base64"),
      inline.mimeType ?? "image/png",
    );

    const meta = res.data?.usageMetadata ?? {};
    return {
      artifact,
      usage: {
        tokensIn: meta.promptTokenCount ?? 0,
        tokensOut: meta.candidatesTokenCount ?? 0,
        cachedTokens: meta.cachedContentTokenCount ?? 0,
        reasoningTokens: 0,
        units: 1,
        costUsd: PRICE_PER_IMAGE_USD,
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
