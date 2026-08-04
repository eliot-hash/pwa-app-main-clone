import { Injectable, Logger } from "@nestjs/common";
import { RpcException } from "@nestjs/microservices";
import { status } from "@grpc/grpc-js";

/**
 * HTTP-клієнт до pwa-ai-service (внутрішній, на :4050). pwa-manager раніше нікого
 * по HTTP не викликав — тут навмисно нативний fetch (Node 18+), без нової
 * залежності. Мережа internal (pwa-network), ai-service без auth-guard, тож
 * автентифікації тут немає; ідентичність тенанта передаємо полем tenantId.
 */
@Injectable()
export class AiServiceClient {
  private readonly logger = new Logger(AiServiceClient.name);
  private readonly baseUrl =
    process.env.AI_SERVICE_URL || "http://ai-service:4050";

  /**
   * vision.extract (синхронно): банер → нормалізований обʼєкт полів лістингу.
   * Повертає рівно те, що віддає ai-service ({ fields }).
   */
  async extractListing(params: {
    tenantId: string;
    imageBase64: string;
    mimeType: string;
    locale?: string;
    instruction?: string;
  }): Promise<{ fields: Record<string, unknown> }> {
    return this.post<{ fields: Record<string, unknown> }>(
      "/v1/vision/extract",
      params,
      20_000,
    );
  }

  /**
   * comments.generate (асинхронно, 202 + taskId): для "Auto-generate" на вкладці
   * Comments. Повертає публічний вигляд задачі (taskId/status). Читання самого
   * результату — окремим шляхом ai-service (наразі поза HTTP-поверхнею).
   */
  async generateComments(params: {
    tenantId: string;
    subject: string;
    locale: string;
    count: number;
    tone?: "positive" | "neutral" | "mixed";
  }): Promise<{ taskId: string; status: string }> {
    return this.post("/v1/comments/generate", params, 15_000);
  }

  /** GET /v1/tasks/:id — публічний вигляд задачі (для поллінгу async-шляхів). */
  async getTask(
    taskId: string,
  ): Promise<{ taskId: string; status: string; resultRef?: string }> {
    return this.get(`/v1/tasks/${encodeURIComponent(taskId)}`, 10_000);
  }

  private async post<T>(
    path: string,
    body: unknown,
    timeoutMs: number,
  ): Promise<T> {
    return this.request<T>("POST", path, body, timeoutMs);
  }

  private async get<T>(path: string, timeoutMs: number): Promise<T> {
    return this.request<T>("GET", path, undefined, timeoutMs);
  }

  private async request<T>(
    method: "GET" | "POST",
    path: string,
    body: unknown,
    timeoutMs: number,
  ): Promise<T> {
    const url = `${this.baseUrl}${path}`;
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), timeoutMs);
    try {
      const res = await fetch(url, {
        method,
        headers: { "content-type": "application/json" },
        body: body !== undefined ? JSON.stringify(body) : undefined,
        signal: ctrl.signal,
      });
      const text = await res.text();
      const data = text ? JSON.parse(text) : {};
      if (!res.ok) {
        throw this.toRpc(res.status, data);
      }
      return data as T;
    } catch (e) {
      if (e instanceof RpcException) throw e;
      // мережевий збій/таймаут/абор — ai-service недоступний
      this.logger.warn(`ai-service ${method} ${path} failed: ${String(e)}`);
      throw new RpcException({
        code: status.UNAVAILABLE,
        message: "ai-service is unavailable",
      });
    } finally {
      clearTimeout(timer);
    }
  }

  /** HTTP-статус ai-service → grpc-статус для чистої відповіді панелі. */
  private toRpc(httpStatus: number, data: any): RpcException {
    const message: string =
      (typeof data?.message === "string" && data.message) ||
      `ai-service error ${httpStatus}`;
    if (httpStatus === 422 || httpStatus === 400) {
      return new RpcException({ code: status.INVALID_ARGUMENT, message });
    }
    if (httpStatus === 429) {
      return new RpcException({ code: status.RESOURCE_EXHAUSTED, message });
    }
    if (httpStatus === 402) {
      return new RpcException({ code: status.FAILED_PRECONDITION, message });
    }
    return new RpcException({ code: status.INTERNAL, message });
  }
}
