import {
  CapabilityAdapter,
  ContentBlockedError,
  InvalidInputError,
  RateLimitError,
  TextGenerateInput,
  TextGenerateOutput,
} from "..";
import { FakeHttpPort, makeCtx } from "./harness";

export interface TextContractFixture {
  adapter: CapabilityAdapter<TextGenerateInput, TextGenerateOutput>;
  http: FakeHttpPort;
  okResponse(text: string): {
    status: number;
    data: any;
    headers: Record<string, string>;
  };
  blockedResponse(): {
    status: number;
    data: any;
    headers: Record<string, string>;
  };
  rateLimitedResponse(scope: "minute" | "day"): {
    status: number;
    data: any;
    headers: Record<string, string>;
  };
  invalidResponse(): {
    status: number;
    data: any;
    headers: Record<string, string>;
  };
}

export function assertTextGenerateContract(
  name: string,
  make: () => TextContractFixture,
) {
  describe(`text.generate contract: ${name}`, () => {
    it("повертає текст і usage у нормалізованих одиницях", async () => {
      const f = make();
      f.http.respondWith(() => f.okResponse("привіт"));
      const out = await f.adapter.execute(
        { prompt: "скажи привіт" },
        makeCtx(),
      );
      expect(out.text).toBe("привіт");
      expect(out.usage.tokensIn).toBeGreaterThan(0);
      expect(out.usage.tokensOut).toBeGreaterThan(0);
      expect(out.usage.costUsd).toBeGreaterThan(0);
    });

    it("розрізняє хвилинний і денний rate limit — це різні механіки обробки", async () => {
      const f = make();
      f.http.respondWith(() => f.rateLimitedResponse("minute"));
      const eMin = await f.adapter
        .execute({ prompt: "x" }, makeCtx())
        .catch((e) => e);
      expect(eMin).toBeInstanceOf(RateLimitError);
      expect((eMin as RateLimitError).scope).toBe("minute");

      const f2 = make();
      f2.http.respondWith(() => f2.rateLimitedResponse("day"));
      const eDay = await f2.adapter
        .execute({ prompt: "x" }, makeCtx())
        .catch((e) => e);
      expect(eDay).toBeInstanceOf(RateLimitError);
      expect((eDay as RateLimitError).scope).toBe("day");
    });

    it("на 400 кидає InvalidInput (unrecoverable), а не retryable-помилку", async () => {
      const f = make();
      f.http.respondWith(() => f.invalidResponse());
      await expect(
        f.adapter.execute({ prompt: "x" }, makeCtx()),
      ).rejects.toBeInstanceOf(InvalidInputError);
    });

    it("на порушення політики кидає ContentBlocked", async () => {
      const f = make();
      f.http.respondWith(() => f.blockedResponse());
      await expect(
        f.adapter.execute({ prompt: "x" }, makeCtx()),
      ).rejects.toBeInstanceOf(ContentBlockedError);
    });

    it("на скасування контексту припиняє роботу протягом 2 с", async () => {
      const f = make();
      f.http.delayMs = 10_000;
      f.http.respondWith(() => f.okResponse("x"));
      const ac = new AbortController();
      const started = Date.now();
      const pending = f.adapter.execute(
        { prompt: "x" },
        makeCtx({ signal: ac.signal }),
      );
      setTimeout(() => ac.abort(), 50);
      await expect(pending).rejects.toBeTruthy();
      expect(Date.now() - started).toBeLessThan(2_000);
    });
  });
}
