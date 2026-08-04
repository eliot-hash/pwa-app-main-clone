import {
  CapabilityAdapter,
  ContentBlockedError,
  InvalidInputError,
  ProviderUnavailableError,
  VisionExtractInput,
  VisionExtractOutput,
} from "..";
import { FakeHttpPort, makeCtx } from "./harness";

export interface VisionContractFixture {
  adapter: CapabilityAdapter<VisionExtractInput, VisionExtractOutput>;
  http: FakeHttpPort;
  /** валідна відповідь провайдера з structured-output обʼєктом полів */
  okResponse(): { status: number; data: any; headers: Record<string, string> };
  /** відповідь "заблоковано політикою" */
  blockedResponse(): {
    status: number;
    data: any;
    headers: Record<string, string>;
  };
  /** відповідь провайдера, де замість JSON-обʼєкта — сміття */
  malformedResponse(): {
    status: number;
    data: any;
    headers: Record<string, string>;
  };
}

const SCHEMA = {
  type: "object",
  properties: {
    name: { type: "string" },
    category: { type: "string" },
  },
};

const input = (
  overrides: Partial<VisionExtractInput> = {},
): VisionExtractInput => ({
  imageBase64: Buffer.from("fake-banner-bytes").toString("base64"),
  mimeType: "image/png",
  jsonSchema: SCHEMA,
  ...overrides,
});

/**
 * ADR-08: один набір тестів проти кожного vision.extract-адаптера.
 * Постумова L: нормалізований обʼєкт полів (не сирий текст провайдера),
 * заповнений usage, і жодного тихого порожнього успіху.
 */
export function assertVisionExtractContract(
  name: string,
  make: () => VisionContractFixture,
) {
  describe(`vision.extract contract: ${name}`, () => {
    it("повертає нормалізований обʼєкт полів, а не сирий текст провайдера", async () => {
      const f = make();
      f.http.respondWith(() => f.okResponse());
      const out = await f.adapter.execute(input(), makeCtx());
      expect(out.fields).toBeDefined();
      expect(typeof out.fields).toBe("object");
      expect(Array.isArray(out.fields)).toBe(false);
    });

    it("передає зображення провайдеру inline (banner іде в запит)", async () => {
      const f = make();
      f.http.respondWith(() => f.okResponse());
      const banner = input();
      await f.adapter.execute(banner, makeCtx());
      expect(JSON.stringify(f.http.calls[0].body)).toContain(
        banner.imageBase64,
      );
    });

    it("відхиляє битий вхід (без зображення/схеми) ДО виклику провайдера", async () => {
      const f = make();
      await expect(
        f.adapter.execute(input({ imageBase64: "" }), makeCtx()),
      ).rejects.toBeInstanceOf(InvalidInputError);
      await expect(
        f.adapter.execute(
          input({ jsonSchema: undefined as unknown as object }),
          makeCtx(),
        ),
      ).rejects.toBeInstanceOf(InvalidInputError);
      // до провайдера жоден із запитів не пішов — гроші не витрачені
      expect(f.http.calls).toHaveLength(0);
    });

    it("на порушення політики кидає ContentBlocked, а не порожній результат", async () => {
      const f = make();
      f.http.respondWith(() => f.blockedResponse());
      await expect(
        f.adapter.execute(input(), makeCtx()),
      ).rejects.toBeInstanceOf(ContentBlockedError);
    });

    it("не-JSON structured output — ProviderUnavailable, не тихий порожній успіх", async () => {
      const f = make();
      f.http.respondWith(() => f.malformedResponse());
      await expect(
        f.adapter.execute(input(), makeCtx()),
      ).rejects.toBeInstanceOf(ProviderUnavailableError);
    });

    it("на скасування контексту припиняє роботу протягом 2 с", async () => {
      const f = make();
      f.http.delayMs = 10_000;
      f.http.respondWith(() => f.okResponse());
      const ac = new AbortController();
      const started = Date.now();
      const pending = f.adapter.execute(
        input(),
        makeCtx({ signal: ac.signal }),
      );
      setTimeout(() => ac.abort(), 50);
      await expect(pending).rejects.toBeTruthy();
      expect(Date.now() - started).toBeLessThan(2_000);
    });

    it("заповнює usage у нормалізованих одиницях", async () => {
      const f = make();
      f.http.respondWith(() => f.okResponse());
      const out = await f.adapter.execute(input(), makeCtx());
      expect(out.usage.units).toBeGreaterThan(0);
      expect(out.usage.costUsd).toBeGreaterThanOrEqual(0);
    });
  });
}
