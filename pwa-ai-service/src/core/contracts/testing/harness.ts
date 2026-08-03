import { ExecCtx, Usage } from "..";
import { HttpPort, HttpResponse } from "../../http/http.port";

/**
 * Спільна обвʼязка контракт-сюїт (ADR-08). Сюїти ганяються проти КОЖНОГО
 * адаптера capability з фейковим HTTP — без грошей і без флаки живого API.
 * Онбординг нового провайдера = зелений прогін сюїти його capability.
 */

export interface RecordedCall {
  url: string;
  body: any;
  headers?: Record<string, string>;
}

type Responder = (call: RecordedCall) => HttpResponse | Promise<HttpResponse>;

export class FakeHttpPort implements HttpPort {
  readonly calls: RecordedCall[] = [];
  private responder: Responder = () => ({ status: 200, data: {}, headers: {} });
  /** штучна затримка відповіді — для тестів скасування */
  delayMs = 0;

  respondWith(responder: Responder) {
    this.responder = responder;
  }

  async post<T>(
    url: string,
    body: unknown,
    opts?: { headers?: Record<string, string>; signal?: AbortSignal },
  ): Promise<HttpResponse<T>> {
    const call: RecordedCall = { url, body, headers: opts?.headers };
    this.calls.push(call);
    if (this.delayMs > 0) {
      await new Promise<void>((resolve, reject) => {
        const t = setTimeout(resolve, this.delayMs);
        opts?.signal?.addEventListener("abort", () => {
          clearTimeout(t);
          reject(new Error("aborted"));
        });
      });
    }
    if (opts?.signal?.aborted) throw new Error("aborted");
    return (await this.responder(call)) as HttpResponse<T>;
  }
}

export function makeCtx(
  overrides: Partial<ExecCtx> = {},
): ExecCtx & { usages: Partial<Usage>[] } {
  const usages: Partial<Usage>[] = [];
  return {
    taskId: "task-test",
    tenantId: "tenant-test",
    attemptNo: 1,
    signal: overrides.signal ?? new AbortController().signal,
    reportUsage: (u) => usages.push(u),
    usages,
    ...overrides,
  };
}
