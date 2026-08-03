import {
  CapabilityAdapter,
  CommentsGenerateInput,
  CommentsGenerateOutput,
  ProviderUnavailableError,
} from "..";
import { FakeHttpPort, makeCtx } from "./harness";

export interface CommentsContractFixture {
  adapter: CapabilityAdapter<CommentsGenerateInput, CommentsGenerateOutput>;
  http: FakeHttpPort;
  /** валідна відповідь провайдера на count коментарів */
  okResponse(call: { body: any }): {
    status: number;
    data: any;
    headers: Record<string, string>;
  };
  /** відповідь без жодного придатного коментаря */
  emptyResponse(): {
    status: number;
    data: any;
    headers: Record<string, string>;
  };
}

export function assertCommentsGenerateContract(
  name: string,
  make: () => CommentsContractFixture,
) {
  const input = (count = 3): CommentsGenerateInput => ({
    subject: "Lucky Casino App",
    locale: "uk",
    count,
  });

  describe(`comments.generate contract: ${name}`, () => {
    it("повертає нормалізовані коментарі з непорожнім text", async () => {
      const f = make();
      f.http.respondWith((call) => f.okResponse(call));
      const out = await f.adapter.execute(input(3), makeCtx());
      expect(out.comments.length).toBeGreaterThan(0);
      expect(out.comments.every((c) => c.text.length > 0)).toBe(true);
    });

    it("порожня відповідь провайдера — ProviderUnavailable, не порожній успіх", async () => {
      const f = make();
      f.http.respondWith(() => f.emptyResponse());
      await expect(
        f.adapter.execute(input(3), makeCtx()),
      ).rejects.toBeInstanceOf(ProviderUnavailableError);
    });

    it("на скасування контексту припиняє роботу протягом 2 с", async () => {
      const f = make();
      f.http.delayMs = 10_000;
      f.http.respondWith((call) => f.okResponse(call));
      const ac = new AbortController();
      const started = Date.now();
      const pending = f.adapter.execute(
        input(3),
        makeCtx({ signal: ac.signal }),
      );
      setTimeout(() => ac.abort(), 50);
      await expect(pending).rejects.toBeTruthy();
      expect(Date.now() - started).toBeLessThan(2_000);
    });

    it("заповнює usage у нормалізованих одиницях (units = коментарі)", async () => {
      const f = make();
      f.http.respondWith((call) => f.okResponse(call));
      const out = await f.adapter.execute(input(3), makeCtx());
      expect(out.usage.units).toBe(out.comments.length);
      expect(out.usage.costUsd).toBeGreaterThanOrEqual(0);
    });
  });
}
