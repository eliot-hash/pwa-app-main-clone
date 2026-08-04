import { FakeHttpPort } from "../../core/contracts/testing/harness";
import { assertVisionExtractContract } from "../../core/contracts/testing/vision-extract.contract";
import { GeminiVisionAdapter } from "./gemini-vision.adapter";

assertVisionExtractContract("gemini/vision", () => {
  const http = new FakeHttpPort();
  const adapter = new GeminiVisionAdapter(http, "test-key");
  return {
    adapter,
    http,
    okResponse: () => ({
      status: 200,
      data: {
        candidates: [
          {
            finishReason: "STOP",
            content: {
              parts: [
                {
                  text: JSON.stringify({
                    name: "Lucky Spins Casino",
                    category: "Casino",
                  }),
                },
              ],
            },
          },
        ],
        usageMetadata: {
          promptTokenCount: 340,
          candidatesTokenCount: 48,
          cachedContentTokenCount: 0,
        },
      },
      headers: {},
    }),
    blockedResponse: () => ({
      status: 200,
      data: { promptFeedback: { blockReason: "SAFETY" }, candidates: [] },
      headers: {},
    }),
    malformedResponse: () => ({
      status: 200,
      data: {
        candidates: [
          {
            finishReason: "STOP",
            content: { parts: [{ text: "not json at all <<<" }] },
          },
        ],
        usageMetadata: {},
      },
      headers: {},
    }),
  };
});
