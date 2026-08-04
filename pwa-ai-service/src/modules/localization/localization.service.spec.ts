import { CapabilityAdapter } from "../../core/contracts";
import { LocalizationService } from "./localization.service";
import { makeModuleFixture, stubAdapter } from "../testing/module-fixture";

/** DeepL-подібний адаптер: перекладає кожен рядок як `<text> [uk]`,
 *  плейсхолдери лишає недоторканими. */
function fakeTranslateAdapter(
  behavior?: (
    text: string,
    key: string,
  ) => { text: string } | { error: string },
): CapabilityAdapter<any, any> {
  return {
    key: "deepl/translate",
    capabilityId: "text.translate",
    model: "deepl-fake",
    caps: { glossary: true },
    execute: (req: any) =>
      Promise.resolve({
        items: req.items.map((i: any) => {
          const r = behavior
            ? behavior(i.text, i.key)
            : { text: `${i.text} [uk]` };
          return "error" in r
            ? { key: i.key, text: "", error: r.error }
            : { key: i.key, text: r.text };
        }),
        usage: {
          tokensIn: 0,
          tokensOut: 0,
          cachedTokens: 0,
          reasoningTokens: 0,
          units: req.items.reduce((n: number, i: any) => n + i.text.length, 0),
          costUsd: 0.001,
        },
      }),
  };
}

describe("LocalizationService", () => {
  const make = () => {
    const f = makeModuleFixture([
      stubAdapter("deepl/translate", "text.translate"),
    ]);
    return { ...f, service: new LocalizationService(f.tasks, f.inline) };
  };

  const items = [
    { key: "a", text: "Hello {name}" },
    { key: "b", text: "Bye" },
  ];

  it("пачка йде в чергу deepl (роутинг: перекладач — deepl, не LLM)", async () => {
    const { service, queue } = make();
    await service.translateBatch({
      tenantId: "t1",
      items,
      sourceLocale: "en",
      targetLocale: "uk",
    });
    expect(queue.enqueued[0].queueName).toBe("q.deepl.translate.standard");
  });

  it("та сама пачка — та сама задача; інша locale — нова", async () => {
    const { service, queue } = make();
    const base = {
      tenantId: "t1",
      items,
      sourceLocale: "en",
      targetLocale: "uk",
    };
    const a = await service.translateBatch(base);
    const b = await service.translateBatch(base);
    expect(b.id).toBe(a.id);
    await service.translateBatch({ ...base, targetLocale: "pl" });
    expect(queue.enqueued).toHaveLength(2);
  });

  it("cacheKey стабільний і чутливий до glossary/prompt версій", () => {
    const { service } = make();
    const item = { key: "a", text: "Hello {name}" };
    expect(service.cacheKey(item, "uk")).toBe(service.cacheKey(item, "uk"));
    expect(service.cacheKey(item, "uk")).not.toBe(service.cacheKey(item, "pl"));
    expect(service.cacheKey(item, "uk", "g2")).not.toBe(
      service.cacheKey(item, "uk", "g1"),
    );
  });

  it("verifyPlaceholders: розбіжність набору — error на елементі, не тихий успіх", () => {
    const { service } = make();
    const verified = service.verifyPlaceholders(items, [
      { key: "a", text: "Привіт name" }, // загубив {name}
      { key: "b", text: "Бувай" },
    ]);
    expect(verified[0].error).toBe("placeholder mismatch");
    expect(verified[1].error).toBeUndefined();
  });

  it("verifyPlaceholders не перезаписує наявну помилку елемента", () => {
    const { service } = make();
    const verified = service.verifyPlaceholders(items, [
      { key: "a", text: "", error: "missing translation" },
      { key: "b", text: "Бувай" },
    ]);
    expect(verified[0].error).toBe("missing translation");
  });
});

describe("LocalizationService.translateSync", () => {
  const makeWith = (adapter = fakeTranslateAdapter()) => {
    const f = makeModuleFixture([adapter]);
    return { ...f, service: new LocalizationService(f.tasks, f.inline) };
  };

  const req = (data: Record<string, string>) => ({
    tenantId: "t1",
    data,
    sourceLocale: "en",
    targetLocale: "uk",
  });

  it("повертає мапу поле→переклад, зберігаючи ключі й порядок", async () => {
    const { service } = makeWith();
    const out = await service.translateSync(
      req({ title: "Welcome", cta: "Sign up", footer: "Bye" }),
    );
    expect(out.data).toEqual({
      title: "Welcome [uk]",
      cta: "Sign up [uk]",
      footer: "Bye [uk]",
    });
    expect(out.errors).toBeUndefined();
  });

  it("синхронний шлях емітить білінг (як і воркер) — не обходить облік", async () => {
    const { service, usage } = makeWith();
    await service.translateSync(req({ a: "hi" }));
    expect(usage.records).toHaveLength(1);
    expect(usage.records[0].provider).toBe("deepl");
    expect(usage.records[0].feature).toBe("localization.sync");
    expect(usage.records[0].estimated).toBe(false);
  });

  it("плейсхолдер загубився → поле в errors, у data лишається оригінал", async () => {
    const dropPlaceholder = fakeTranslateAdapter((text) => ({
      text: text.replace(/\{[^}]+\}/g, ""), // прибирає {name}
    }));
    const { service } = makeWith(dropPlaceholder);
    const out = await service.translateSync(
      req({ greeting: "Hello {name}", ok: "Yes" }),
    );
    expect(out.errors?.greeting).toBe("placeholder mismatch");
    expect(out.data.greeting).toBe("Hello {name}"); // оригінал, не биту версію
    expect(out.data.ok).toBe("Yes"); // без плейсхолдерів — переклад без помилки
  });

  it("порожній data і завеликий набір відхиляються до виклику провайдера", async () => {
    const { service, usage } = makeWith();
    await expect(service.translateSync(req({}))).rejects.toThrow();
    const big: Record<string, string> = {};
    for (let i = 0; i < 101; i++) big[`k${i}`] = "x";
    await expect(service.translateSync(req(big))).rejects.toThrow();
    expect(usage.records).toHaveLength(0);
  });
});
