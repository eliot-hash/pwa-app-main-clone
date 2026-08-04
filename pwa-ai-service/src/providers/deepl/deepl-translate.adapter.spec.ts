import { FakeHttpPort, makeCtx } from "../../core/contracts/testing/harness";
import { assertTextTranslateContract } from "../../core/contracts/testing/text-translate.contract";
import { DeeplTranslateAdapter } from "./deepl-translate.adapter";

assertTextTranslateContract("deepl/translate", () => {
  const http = new FakeHttpPort();
  const adapter = new DeeplTranslateAdapter(http, "test-key");
  return {
    adapter,
    http,
    okResponse: (call) => ({
      status: 200,
      data: {
        translations: (call.body.text as string[]).map((t) => ({
          text: `${t} [uk]`,
        })),
      },
      headers: {},
    }),
    partialFailureResponse: (call) => ({
      status: 200,
      data: {
        translations: (call.body.text as string[]).map((t, idx) =>
          idx === 1 ? { text: "" } : { text: `${t} [uk]` },
        ),
      },
      headers: {},
    }),
  };
});

describe("deepl endpoint selection", () => {
  const ok = () => ({
    status: 200,
    data: { translations: [{ text: "привіт" }] },
    headers: {},
  });
  const translate = (adapter: DeeplTranslateAdapter, http: FakeHttpPort) => {
    http.respondWith(ok);
    return adapter.execute(
      {
        items: [{ key: "a", text: "hi" }],
        sourceLocale: "en",
        targetLocale: "uk",
      },
      makeCtx(),
    );
  };

  it("Free-ключ (:fx) ходить на api-free.deepl.com", async () => {
    const http = new FakeHttpPort();
    await translate(new DeeplTranslateAdapter(http, "abc:fx"), http);
    expect(http.calls[0].url).toBe("https://api-free.deepl.com/v2/translate");
  });

  it("Pro-ключ (без :fx) ходить на api.deepl.com", async () => {
    const http = new FakeHttpPort();
    await translate(new DeeplTranslateAdapter(http, "abc"), http);
    expect(http.calls[0].url).toBe("https://api.deepl.com/v2/translate");
  });
});
