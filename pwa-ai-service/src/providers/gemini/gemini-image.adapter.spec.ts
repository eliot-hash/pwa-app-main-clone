import { InMemoryArtifactStore } from "../../core/artifacts/artifact.store";
import { FakeHttpPort } from "../../core/contracts/testing/harness";
import { assertImageGenerateContract } from "../../core/contracts/testing/image-generate.contract";
import { GeminiImageAdapter } from "./gemini-image.adapter";

const PNG_BASE64 = Buffer.from("fake-png-bytes").toString("base64");

assertImageGenerateContract("gemini/image", () => {
  const http = new FakeHttpPort();
  const adapter = new GeminiImageAdapter(
    http,
    new InMemoryArtifactStore(),
    "test-key",
  );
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
                { inlineData: { mimeType: "image/png", data: PNG_BASE64 } },
              ],
            },
          },
        ],
        usageMetadata: {
          promptTokenCount: 12,
          candidatesTokenCount: 1290,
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
  };
});
