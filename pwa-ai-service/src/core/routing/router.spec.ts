import { AdapterRegistry } from "../registry/adapter-registry";
import { CapabilityRouter } from "./router";
import { RoutingConfig } from "./routing.config";
import { stubAdapter } from "../../modules/testing/module-fixture";

describe("CapabilityRouter (ADR-09: роутинг — дані)", () => {
  const config: RoutingConfig = {
    "image.generate": {
      default: "gemini/image",
      fallback: ["openai/image"],
      rules: [{ when: { aspectRatio: "21:9" }, use: "openai/image" }],
    },
    "text.translate": {
      default: "deepl/translate",
      fallback: [],
    },
  };

  const registry = new AdapterRegistry();
  registry.register(
    stubAdapter("gemini/image", "image.generate", {
      aspectRatios: ["1:1", "16:9"],
    }),
  );
  registry.register(
    stubAdapter("openai/image", "image.generate", {
      aspectRatios: ["1:1", "16:9", "21:9"],
      seed: true,
    }),
  );
  registry.register(stubAdapter("deepl/translate", "text.translate"));
  const router = new CapabilityRouter(registry, config);

  it("будує ланцюг default → fallback", () => {
    expect(router.plan("image.generate", { prompt: "x" })).toEqual([
      "gemini/image",
      "openai/image",
    ]);
  });

  it("правило when переставляє адаптер на початок ланцюга", () => {
    expect(
      router.plan("image.generate", { prompt: "x", aspectRatio: "21:9" }),
    ).toEqual(["openai/image"]);
  });

  it("виключає з ланцюга адаптер, чиї caps не покривають запит", () => {
    // seed вміє лише openai — gemini відпадає ще на роутингу, не в рантаймі
    expect(router.plan("image.generate", { prompt: "x", seed: 42 })).toEqual([
      "openai/image",
    ]);
  });

  it("жоден адаптер не підтримує запит — явна помилка, не тихе округлення", () => {
    expect(() =>
      router.plan("image.generate", { prompt: "x", aspectRatio: "13:37" }),
    ).toThrow(/no adapter/);
  });

  it("незареєстрований адаптер з конфігу мовчки не ламає ланцюг", () => {
    const cfg: RoutingConfig = {
      "text.translate": {
        default: "deepl/translate",
        fallback: ["ghost/translate"],
      },
    };
    const r = new CapabilityRouter(registry, cfg);
    expect(r.plan("text.translate", { items: [] })).toEqual([
      "deepl/translate",
    ]);
  });

  it("відсутній маршрут для capability — помилка конфігурації", () => {
    expect(() => router.plan("text.generate", { prompt: "x" })).toThrow(
      /no route/,
    );
  });
});
