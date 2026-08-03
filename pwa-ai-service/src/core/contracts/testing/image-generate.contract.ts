import {
  CapabilityAdapter,
  CapabilityUnsupportedError,
  ContentBlockedError,
  ImageGenerateInput,
  ImageGenerateOutput,
} from "..";
import { FakeHttpPort, makeCtx } from "./harness";

export interface ImageContractFixture {
  adapter: CapabilityAdapter<ImageGenerateInput, ImageGenerateOutput>;
  http: FakeHttpPort;
  /** відповідь провайдера з одним валідним зображенням */
  okResponse(): { status: number; data: any; headers: Record<string, string> };
  /** відповідь провайдера "заблоковано політикою" */
  blockedResponse(): {
    status: number;
    data: any;
    headers: Record<string, string>;
  };
}

/**
 * ADR-08: один набір тестів проти кожного image.generate-адаптера.
 * Це і є визначення L: постумови однакові незалежно від провайдера.
 */
export function assertImageGenerateContract(
  name: string,
  make: () => ImageContractFixture,
) {
  describe(`image.generate contract: ${name}`, () => {
    it("повертає нормалізований артефакт з нашим ref, не провайдерським URL", async () => {
      const f = make();
      f.http.respondWith(() => f.okResponse());
      const out = await f.adapter.execute(
        { prompt: "кіт у скафандрі" },
        makeCtx(),
      );
      expect(out.artifact.ref).toMatch(/^art:/);
      expect(out.artifact.mimeType).toMatch(/^image\//);
      expect(out.artifact.sizeBytes).toBeGreaterThan(0);
    });

    it("відхиляє незадеклароване співвідношення сторін, а не округляє мовчки", async () => {
      const f = make();
      const declared = f.adapter.caps.aspectRatios ?? [];
      const undeclared = "13:37";
      expect(declared).not.toContain(undeclared);
      await expect(
        f.adapter.execute({ prompt: "x", aspectRatio: undeclared }, makeCtx()),
      ).rejects.toBeInstanceOf(CapabilityUnsupportedError);
      // до провайдера запит не пішов — гроші не витрачені
      expect(f.http.calls).toHaveLength(0);
    });

    it("при seed у caps передає seed провайдеру; без seed у caps — кидає, не ігнорує", async () => {
      const f = make();
      f.http.respondWith(() => f.okResponse());
      if (f.adapter.caps.seed) {
        await f.adapter.execute({ prompt: "x", seed: 42 }, makeCtx());
        expect(JSON.stringify(f.http.calls[0].body)).toContain("42");
      } else {
        await expect(
          f.adapter.execute({ prompt: "x", seed: 42 }, makeCtx()),
        ).rejects.toBeInstanceOf(CapabilityUnsupportedError);
      }
    });

    it("на порушення політики кидає ContentBlocked, а не повертає порожній результат", async () => {
      const f = make();
      f.http.respondWith(() => f.blockedResponse());
      await expect(
        f.adapter.execute({ prompt: "x" }, makeCtx()),
      ).rejects.toBeInstanceOf(ContentBlockedError);
    });

    it("на скасування контексту припиняє роботу протягом 2 с", async () => {
      const f = make();
      f.http.delayMs = 10_000;
      f.http.respondWith(() => f.okResponse());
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

    it("заповнює usage у нормалізованих одиницях", async () => {
      const f = make();
      f.http.respondWith(() => f.okResponse());
      const out = await f.adapter.execute({ prompt: "x" }, makeCtx());
      expect(out.usage.units).toBeGreaterThan(0);
      expect(out.usage.costUsd).toBeGreaterThan(0);
    });
  });
}
