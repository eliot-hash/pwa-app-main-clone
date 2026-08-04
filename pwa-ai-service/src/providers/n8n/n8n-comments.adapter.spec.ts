import { FakeHttpPort, makeCtx } from "../../core/contracts/testing/harness";
import { assertCommentsGenerateContract } from "../../core/contracts/testing/comments-generate.contract";
import { N8nCommentsAdapter } from "./n8n-comments.adapter";

const WEBHOOK = "https://s2.n8nbeton.online/webhook/test";

assertCommentsGenerateContract("n8n/comments", () => {
  const http = new FakeHttpPort();
  const adapter = new N8nCommentsAdapter(http, WEBHOOK);
  return {
    adapter,
    http,
    // реальний wire-формат воркфлоу (записаний live 2026-08-04): top-level
    // масив, фіксована пачка з 15 незалежно від count
    okResponse: () => ({
      status: 200,
      data: Array.from({ length: 15 }, (_, i) => ({
        full_name: `User ${i + 1}`,
        date: "2026-07-29",
        rating: 5,
        description: `Чудовий застосунок №${i + 1}`,
      })),
      headers: {},
    }),
    emptyResponse: () => ({ status: 200, data: [], headers: {} }),
  };
});

describe("n8n/comments normalization", () => {
  it("приймає масив рядків і обгортку output, нормалізує в один формат", async () => {
    const http = new FakeHttpPort();
    const adapter = new N8nCommentsAdapter(http, WEBHOOK);
    http.respondWith(() => ({
      status: 200,
      data: { output: ["Перший коментар", "  ", { comment: "Другий" }] },
      headers: {},
    }));
    const out = await adapter.execute(
      { subject: "App", locale: "uk", count: 2 },
      makeCtx(),
    );
    expect(out.comments).toEqual([
      { text: "Перший коментар" },
      { text: "Другий" },
    ]);
  });

  it("мапить реальний формат воркфлоу і обрізає пачку до запитаного count", async () => {
    const http = new FakeHttpPort();
    const adapter = new N8nCommentsAdapter(http, WEBHOOK);
    http.respondWith(() => ({
      status: 200,
      data: [
        {
          full_name: "Sarah J.",
          date: "2026-07-29",
          rating: 5,
          description: "Love it 🔥🔥🔥",
        },
        {
          full_name: "Miguel R.",
          date: "2026-07-15",
          rating: 4.5,
          description: "Muy buena aplicación",
        },
        {
          full_name: "Chen W.",
          date: "2026-07-09",
          rating: 4,
          description: "Good app overall",
        },
      ],
      headers: {},
    }));
    const out = await adapter.execute(
      { subject: "App", locale: "uk", count: 2 },
      makeCtx(),
    );
    expect(out.comments).toHaveLength(2);
    expect(out.comments[0]).toEqual({
      author: "Sarah J.",
      date: "2026-07-29",
      rating: 5,
      text: "Love it 🔥🔥🔥",
    });
    expect(out.usage.units).toBe(2);
  });

  it("проносить developer_response як developerResponse, коли воркфлоу його віддає", async () => {
    const http = new FakeHttpPort();
    const adapter = new N8nCommentsAdapter(http, WEBHOOK);
    http.respondWith(() => ({
      status: 200,
      data: [
        {
          full_name: "James P.",
          rating: 5,
          description: "Best casino app — cashed out in minutes!",
          developer_response: "Thanks James! Glad you enjoyed it.",
        },
        {
          full_name: "Sofia R.",
          rating: 4,
          description: "Solid app",
          // без відповіді розробника — має лишитись undefined
        },
      ],
      headers: {},
    }));
    const out = await adapter.execute(
      { subject: "App", locale: "en", count: 2 },
      makeCtx(),
    );
    expect(out.comments[0].developerResponse).toBe(
      "Thanks James! Glad you enjoyed it.",
    );
    expect(out.comments[1].developerResponse).toBeUndefined();
  });
});
