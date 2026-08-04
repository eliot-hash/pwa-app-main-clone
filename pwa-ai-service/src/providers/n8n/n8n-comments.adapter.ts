import {
  CapabilityAdapter,
  CapabilityFlags,
  CommentsGenerateInput,
  CommentsGenerateOutput,
  ExecCtx,
  GeneratedComment,
  InvalidInputError,
  ProviderUnavailableError,
  RateLimitError,
} from "../../core/contracts";
import { HttpPort } from "../../core/http/http.port";

/**
 * "Наш" провайдер: n8n-воркфлоу за вебхуком. Для платформи він такий самий
 * зовнішній провайдер, як gemini чи deepl — той самий контракт, та сама
 * контракт-сюїта, та сама класифікація помилок. Внутрішність походження
 * не дає права на слабші постумови.
 */
export class N8nCommentsAdapter implements CapabilityAdapter<
  CommentsGenerateInput,
  CommentsGenerateOutput
> {
  readonly key = "n8n/comments";
  readonly capabilityId = "comments.generate" as const;
  readonly model = "n8n-comments-v1";
  readonly caps: CapabilityFlags = {};

  constructor(
    private readonly http: HttpPort,
    private readonly webhookUrl: string,
  ) {}

  async execute(
    req: CommentsGenerateInput,
    ctx: ExecCtx,
  ): Promise<CommentsGenerateOutput> {
    ctx.reportUsage({ units: req.count, costUsd: 0 });

    const res = await this.http.post(
      this.webhookUrl,
      {
        subject: req.subject,
        locale: req.locale,
        count: req.count,
        tone: req.tone ?? "mixed",
        taskId: ctx.taskId,
      },
      { signal: ctx.signal, timeoutMs: 120_000 },
    );

    this.throwOnHttpError(res.status, res.data);

    const normalized = this.normalize(res.data);
    if (normalized.length === 0) {
      throw new ProviderUnavailableError("n8n webhook returned no comments");
    }
    // воркфлоу віддає фіксовану пачку і ігнорує count — постумова наша:
    // повертаємо рівно стільки, скільки просили
    const comments = normalized.slice(0, req.count);

    return {
      comments,
      usage: {
        tokensIn: 0,
        tokensOut: 0,
        cachedTokens: 0,
        reasoningTokens: 0,
        units: comments.length,
        // вартість LLM усередині воркфлоу видна n8n, не нам — тут 0,
        // реальний облік перенесеться сюди, коли вебхук почне віддавати usage
        costUsd: 0,
      },
    };
  }

  /**
   * Нормалізація завжди (правило 4 L): приймаємо і масив рядків, і масив
   * обʼєктів, і обгортку { comments: [...] } — назовні йде один формат.
   */
  private normalize(data: any): GeneratedComment[] {
    const raw: any[] = Array.isArray(data)
      ? data
      : Array.isArray(data?.comments)
        ? data.comments
        : Array.isArray(data?.output)
          ? data.output
          : [];

    return raw
      .map((item): GeneratedComment | null => {
        if (typeof item === "string") {
          return item.trim() ? { text: item.trim() } : null;
        }
        // реальний wire-формат воркфлоу: { full_name, date, rating, description }
        const text =
          item?.description ?? item?.text ?? item?.comment ?? item?.message;
        if (typeof text !== "string" || !text.trim()) return null;
        const author = item?.full_name ?? item?.author;
        // публічна відповідь розробника (store reply) — опційна: воркфлоу може
        // її не віддавати, тоді поле лишається undefined
        const developerResponse =
          item?.developer_response ??
          item?.developerResponse ??
          item?.reply ??
          item?.response;
        return {
          text: text.trim(),
          author: typeof author === "string" ? author : undefined,
          rating: typeof item.rating === "number" ? item.rating : undefined,
          date: typeof item.date === "string" ? item.date : undefined,
          developerResponse:
            typeof developerResponse === "string" && developerResponse.trim()
              ? developerResponse.trim()
              : undefined,
        };
      })
      .filter((c): c is GeneratedComment => c !== null);
  }

  private throwOnHttpError(status: number, data: any): void {
    if (status < 400) return;
    const message: string =
      data?.message ?? data?.error ?? `n8n webhook http ${status}`;
    if (status === 429) throw new RateLimitError("minute", undefined, message);
    if (status === 400 || status === 404) throw new InvalidInputError(message);
    throw new ProviderUnavailableError(message);
  }
}
