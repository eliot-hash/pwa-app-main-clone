import { FakeHttpPort } from "../../core/contracts/testing/harness";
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
