import { LocalizationService } from "./localization.service";
import { makeModuleFixture, stubAdapter } from "../testing/module-fixture";

describe("LocalizationService", () => {
  const make = () => {
    const f = makeModuleFixture([
      stubAdapter("deepl/translate", "text.translate"),
    ]);
    return { ...f, service: new LocalizationService(f.tasks) };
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
