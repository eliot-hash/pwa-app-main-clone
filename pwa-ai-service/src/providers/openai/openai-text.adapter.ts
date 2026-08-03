import {
  CapabilityAdapter,
  CapabilityFlags,
  ContentBlockedError,
  ExecCtx,
  InvalidInputError,
  ProviderUnavailableError,
  RateLimitError,
  TextGenerateInput,
  TextGenerateOutput,
} from "../../core/contracts";
import { HttpPort } from "../../core/http/http.port";
import { estimateTokens } from "../../core/quota/multi-bucket";

const OPENAI_URL = "https://api.openai.com/v1/chat/completions";
const PRICE_IN_PER_1M = 2.0;
const PRICE_OUT_PER_1M = 8.0;

export class OpenAiTextAdapter implements CapabilityAdapter<
  TextGenerateInput,
  TextGenerateOutput
> {
  readonly key = "openai/text";
  readonly capabilityId = "text.generate" as const;
  readonly model = "gpt-4.1-2025-04-14";
  readonly caps: CapabilityFlags = {
    jsonSchema: true,
    maxOutputTokens: 32_768,
  };

  constructor(
    private readonly http: HttpPort,
    private readonly apiKey: string,
  ) {}

  async execute(
    req: TextGenerateInput,
    ctx: ExecCtx,
  ): Promise<TextGenerateOutput> {
    // оцінка до виклику: при обриві стріму списується вона, а не нуль
    const estimatedIn = estimateTokens(req.prompt);
    ctx.reportUsage({
      tokensIn: estimatedIn,
      costUsd: (estimatedIn / 1_000_000) * PRICE_IN_PER_1M,
    });

    const res = await this.http.post(
      OPENAI_URL,
      {
        model: this.model,
        messages: [{ role: "user", content: req.prompt }],
        ...(req.maxOutputTokens
          ? { max_completion_tokens: req.maxOutputTokens }
          : {}),
        ...(req.temperature !== undefined
          ? { temperature: req.temperature }
          : {}),
        ...(req.jsonSchema
          ? {
              response_format: {
                type: "json_schema",
                json_schema: { name: "output", schema: req.jsonSchema },
              },
            }
          : {}),
      },
      {
        headers: { authorization: `Bearer ${this.apiKey}` },
        signal: ctx.signal,
        timeoutMs: 120_000,
      },
    );

    this.throwOnHttpError(res.status, res.data, res.headers);

    const choice = res.data?.choices?.[0];
    if (choice?.finish_reason === "content_filter") {
      throw new ContentBlockedError("content_filter");
    }
    if (typeof choice?.message?.content !== "string") {
      throw new ProviderUnavailableError("openai returned no message content");
    }

    const u = res.data?.usage ?? {};
    const tokensIn = u.prompt_tokens ?? 0;
    const tokensOut = u.completion_tokens ?? 0;
    return {
      text: choice.message.content,
      usage: {
        tokensIn,
        tokensOut,
        cachedTokens: u.prompt_tokens_details?.cached_tokens ?? 0,
        // тарифікуються як вихідні — найчастіша причина несподіваного рахунку
        reasoningTokens: u.completion_tokens_details?.reasoning_tokens ?? 0,
        units: 0,
        costUsd:
          (tokensIn / 1_000_000) * PRICE_IN_PER_1M +
          (tokensOut / 1_000_000) * PRICE_OUT_PER_1M,
      },
    };
  }

  private throwOnHttpError(
    status: number,
    data: any,
    headers: Record<string, string>,
  ): void {
    if (status < 400) return;
    const message: string = data?.error?.message ?? `openai http ${status}`;
    if (status === 429) {
      const scope = /per day|RPD|daily/i.test(message) ? "day" : "minute";
      const retryAfter = headers["retry-after"];
      throw new RateLimitError(
        scope,
        retryAfter ? Math.round(parseFloat(retryAfter) * 1000) : undefined,
        message,
      );
    }
    if (status === 400) throw new InvalidInputError(message);
    throw new ProviderUnavailableError(message);
  }
}
