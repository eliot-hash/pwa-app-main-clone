import { CapabilityAdapter, TextTranslateInput, TextTranslateOutput } from "..";
import { FakeHttpPort, makeCtx } from "./harness";

export interface TranslateContractFixture {
  adapter: CapabilityAdapter<TextTranslateInput, TextTranslateOutput>;
  http: FakeHttpPort;
  /** відповідь, що перекладає кожен вхідний рядок як `<text>-translated` */
  okResponse(call: { body: any }): {
    status: number;
    data: any;
    headers: Record<string, string>;
  };
  /** відповідь, де другий елемент пачки збійний */
  partialFailureResponse(call: { body: any }): {
    status: number;
    data: any;
    headers: Record<string, string>;
  };
}

export function assertTextTranslateContract(
  name: string,
  make: () => TranslateContractFixture,
) {
  const input = (
    items: { key: string; text: string }[],
  ): TextTranslateInput => ({
    items,
    sourceLocale: "en",
    targetLocale: "uk",
  });

  describe(`text.translate contract: ${name}`, () => {
    it("зберігає відповідність key → переклад для всієї пачки", async () => {
      const f = make();
      f.http.respondWith((call) => f.okResponse(call));
      const out = await f.adapter.execute(
        input([
          { key: "a", text: "one" },
          { key: "b", text: "two" },
        ]),
        makeCtx(),
      );
      expect(out.items.map((i) => i.key)).toEqual(["a", "b"]);
      expect(out.items.every((i) => i.text.length > 0)).toBe(true);
    });

    it("збій одного елемента не валить пачку: решта перекладена, збійний позначено error", async () => {
      const f = make();
      f.http.respondWith((call) => f.partialFailureResponse(call));
      const out = await f.adapter.execute(
        input([
          { key: "a", text: "one" },
          { key: "b", text: "two" },
          { key: "c", text: "three" },
        ]),
        makeCtx(),
      );
      expect(out.items).toHaveLength(3);
      expect(out.items.filter((i) => i.error)).toHaveLength(1);
      expect(
        out.items.filter((i) => !i.error).every((i) => i.text.length > 0),
      ).toBe(true);
    });

    it("плейсхолдери входу присутні у виході — це постумова capability, не побажання", async () => {
      const f = make();
      f.http.respondWith((call) => f.okResponse(call));
      const out = await f.adapter.execute(
        input([
          { key: "greeting", text: "Hello {name}, you have {count} items" },
        ]),
        makeCtx(),
      );
      expect(out.items[0].text).toContain("{name}");
      expect(out.items[0].text).toContain("{count}");
    });

    it("заповнює usage", async () => {
      const f = make();
      f.http.respondWith((call) => f.okResponse(call));
      const out = await f.adapter.execute(
        input([{ key: "a", text: "one" }]),
        makeCtx(),
      );
      expect(out.usage.costUsd).toBeGreaterThanOrEqual(0);
      expect(out.usage.units).toBeGreaterThan(0);
    });
  });
}
