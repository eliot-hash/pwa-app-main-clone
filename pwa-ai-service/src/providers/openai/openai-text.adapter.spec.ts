import { FakeHttpPort } from "../../core/contracts/testing/harness";
import { assertTextGenerateContract } from "../../core/contracts/testing/text-generate.contract";
import { OpenAiTextAdapter } from "./openai-text.adapter";

assertTextGenerateContract("openai/text", () => {
  const http = new FakeHttpPort();
  const adapter = new OpenAiTextAdapter(http, "test-key");
  return {
    adapter,
    http,
    okResponse: (text: string) => ({
      status: 200,
      data: {
        choices: [
          {
            finish_reason: "stop",
            message: { role: "assistant", content: text },
          },
        ],
        usage: {
          prompt_tokens: 12,
          completion_tokens: 34,
          prompt_tokens_details: { cached_tokens: 0 },
          completion_tokens_details: { reasoning_tokens: 0 },
        },
      },
      headers: {},
    }),
    blockedResponse: () => ({
      status: 200,
      data: {
        choices: [
          {
            finish_reason: "content_filter",
            message: { role: "assistant", content: "" },
          },
        ],
        usage: { prompt_tokens: 12, completion_tokens: 0 },
      },
      headers: {},
    }),
    rateLimitedResponse: (scope: "minute" | "day") => ({
      status: 429,
      data: {
        error: {
          message:
            scope === "day"
              ? "Rate limit reached: requests per day (RPD) exceeded"
              : "Rate limit reached: tokens per min (TPM) exceeded",
        },
      },
      headers: { "retry-after": "2" },
    }),
    invalidResponse: () => ({
      status: 400,
      data: { error: { message: "Invalid request: bad schema" } },
      headers: {},
    }),
  };
});
