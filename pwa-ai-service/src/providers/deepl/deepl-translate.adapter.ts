import {
  CapabilityAdapter,
  CapabilityFlags,
  ExecCtx,
  InvalidInputError,
  ProviderUnavailableError,
  RateLimitError,
  TextTranslateInput,
  TextTranslateOutput,
} from "../../core/contracts";
import { HttpPort } from "../../core/http/http.port";

const DEEPL_PRO_URL = "https://api.deepl.com/v2/translate";
const DEEPL_FREE_URL = "https://api-free.deepl.com/v2/translate";
const PRICE_PER_1M_CHARS_USD = 25.0;

/** Free-ключі мають суфікс ":fx" і ходять на окремий хост (api-free). */
function deeplEndpoint(apiKey: string): string {
  return apiKey.endsWith(":fx") ? DEEPL_FREE_URL : DEEPL_PRO_URL;
}

export class DeeplTranslateAdapter implements CapabilityAdapter<
  TextTranslateInput,
  TextTranslateOutput
> {
  readonly key = "deepl/translate";
  readonly capabilityId = "text.translate" as const;
  readonly model = "deepl-v2";
  readonly caps: CapabilityFlags = {
    glossary: true,
    maxChars: 128 * 1024,
  };

  constructor(
    private readonly http: HttpPort,
    private readonly apiKey: string,
  ) {}

  async execute(
    req: TextTranslateInput,
    ctx: ExecCtx,
  ): Promise<TextTranslateOutput> {
    const chars = req.items.reduce((n, i) => n + i.text.length, 0);
    ctx.reportUsage({
      units: chars,
      costUsd: (chars / 1_000_000) * PRICE_PER_1M_CHARS_USD,
    });

    const res = await this.http.post(
      deeplEndpoint(this.apiKey),
      {
        text: req.items.map((i) => i.text),
        source_lang: req.sourceLocale.toUpperCase(),
        target_lang: req.targetLocale.toUpperCase(),
        // {плейсхолдери} лишаються недоторканими — частина постумови capability
        tag_handling: "xml",
        ...(req.glossaryVersion ? { glossary_id: req.glossaryVersion } : {}),
      },
      {
        headers: { authorization: `DeepL-Auth-Key ${this.apiKey}` },
        signal: ctx.signal,
        timeoutMs: 60_000,
      },
    );

    this.throwOnHttpError(res.status, res.data);

    const translations: any[] = res.data?.translations ?? [];
    // збій одного елемента не валить пачку: позиційний мапінг, дірки → error
    const items = req.items.map((item, idx) => {
      const t = translations[idx];
      if (!t || typeof t.text !== "string" || t.text.length === 0) {
        return {
          key: item.key,
          text: "",
          error: t?.error ?? "missing translation",
        };
      }
      return { key: item.key, text: t.text };
    });

    return {
      items,
      usage: {
        tokensIn: 0,
        tokensOut: 0,
        cachedTokens: 0,
        reasoningTokens: 0,
        units: chars,
        costUsd: (chars / 1_000_000) * PRICE_PER_1M_CHARS_USD,
      },
    };
  }

  private throwOnHttpError(status: number, data: any): void {
    if (status < 400) return;
    const message: string = data?.message ?? `deepl http ${status}`;
    if (status === 429) throw new RateLimitError("minute", undefined, message);
    // 456 = quota exceeded: місячний ліміт символів — механіка "day"
    if (status === 456) throw new RateLimitError("day", undefined, message);
    if (status === 400) throw new InvalidInputError(message);
    throw new ProviderUnavailableError(message);
  }
}
