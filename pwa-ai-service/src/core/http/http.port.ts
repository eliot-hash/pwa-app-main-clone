import axios, { AxiosInstance } from "axios";

/**
 * Вузький HTTP-порт замість прямого axios в адаптерах: контракт-сюїта
 * підставляє фейк і ганяє ті самі тести без живого API (record/replay).
 */
export interface HttpResponse<T = any> {
  status: number;
  data: T;
  headers: Record<string, string>;
}

export interface HttpPort {
  post<T = any>(
    url: string,
    body: unknown,
    opts?: {
      headers?: Record<string, string>;
      signal?: AbortSignal;
      timeoutMs?: number;
    },
  ): Promise<HttpResponse<T>>;
}

export class AxiosHttpPort implements HttpPort {
  constructor(private readonly client: AxiosInstance = axios.create()) {}

  async post<T>(
    url: string,
    body: unknown,
    opts?: {
      headers?: Record<string, string>;
      signal?: AbortSignal;
      timeoutMs?: number;
    },
  ): Promise<HttpResponse<T>> {
    const res = await this.client.post<T>(url, body, {
      headers: opts?.headers,
      signal: opts?.signal,
      timeout: opts?.timeoutMs,
      // класифікація статусів — справа адаптера, не транспорту
      validateStatus: () => true,
    });
    return {
      status: res.status,
      data: res.data,
      headers: Object.fromEntries(
        Object.entries(res.headers).map(([k, v]) => [
          k.toLowerCase(),
          String(v),
        ]),
      ),
    };
  }
}
