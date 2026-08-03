import {
  AiJobData,
  CapabilityAdapter,
  ContentBlockedError,
  ProviderUnavailableError,
} from "../contracts";
import { InMemoryArtifactStore } from "../artifacts/artifact.store";
import { AdapterRegistry } from "../registry/adapter-registry";
import { CapabilityRouter } from "../routing/router";
import { JobQueuePort } from "../queue/job-queue.port";
import { InMemoryTaskRepository } from "./task.repository";
import { TaskService } from "./task.service";

class FakeQueue implements JobQueuePort {
  readonly enqueued: { queueName: string; jobId: string; data: AiJobData }[] =
    [];
  async enqueue(
    queueName: string,
    jobId: string,
    data: AiJobData,
  ): Promise<void> {
    this.enqueued.push({ queueName, jobId, data });
  }
}

function fakeAdapter(key: string): CapabilityAdapter<any, any> {
  return {
    key,
    capabilityId: "image.generate",
    model: `${key}-model`,
    caps: { aspectRatios: ["1:1", "16:9"] },
    execute: async () => ({}),
  };
}

describe("TaskService (ADR-05: Task ≠ Job)", () => {
  let service: TaskService;
  let repo: InMemoryTaskRepository;
  let queue: FakeQueue;

  beforeEach(() => {
    const registry = new AdapterRegistry();
    registry.register(fakeAdapter("gemini/image"));
    registry.register(fakeAdapter("openai/image"));
    repo = new InMemoryTaskRepository();
    queue = new FakeQueue();
    service = new TaskService(
      repo,
      new InMemoryArtifactStore(),
      queue,
      new CapabilityRouter(registry),
    );
  });

  const submit = (idempotencyKey = "key-1") =>
    service.submit({
      capability: "image.generate",
      tenantId: "t1",
      sla: "interactive",
      idempotencyKey,
      input: { prompt: "кіт" },
    });

  it("ставить джоб у чергу провайдера×capability×SLA, у джобі — покажчик, не тіло", async () => {
    const task = await submit();
    expect(task.status).toBe("running");
    expect(queue.enqueued).toHaveLength(1);
    expect(queue.enqueued[0].queueName).toBe("q.gemini.image.interactive");
    expect(queue.enqueued[0].jobId).toBe(`${task.id}.1`);
    expect(queue.enqueued[0].data.inputRef).toMatch(/^art:/);
    expect((queue.enqueued[0].data as any).prompt).toBeUndefined();
  });

  it("подвійний submit з тим самим idempotencyKey не породжує другий джоб", async () => {
    const first = await submit();
    const second = await submit();
    expect(second.id).toBe(first.id);
    expect(queue.enqueued).toHaveLength(1);
  });

  it("fallback: нова спроба йде наступному провайдеру з тим самим taskId", async () => {
    const task = await submit();
    await service.advance(task.id, new ProviderUnavailableError("gemini down"));

    expect(queue.enqueued).toHaveLength(2);
    expect(queue.enqueued[1].queueName).toBe("q.openai.image.interactive");
    expect(queue.enqueued[1].data.taskId).toBe(task.id);
    expect(queue.enqueued[1].data.attemptNo).toBe(2);
    expect((await repo.get(task.id)).status).toBe("running");
  });

  it("вичерпаний ланцюг → чесна відмова з кодом помилки", async () => {
    const task = await submit();
    await service.advance(task.id, new ProviderUnavailableError("gemini down"));
    await service.advance(task.id, new ProviderUnavailableError("openai down"));

    const failed = await repo.get(task.id);
    expect(failed.status).toBe("failed");
    expect(failed.errorCode).toBe("PROVIDER_UNAVAILABLE");
    expect(queue.enqueued).toHaveLength(2);
  });

  it("ContentBlocked не йде у fallback: політика спільна для всіх провайдерів", async () => {
    const task = await submit();
    await service.advance(task.id, new ContentBlockedError("SAFETY"));

    expect((await repo.get(task.id)).status).toBe("failed");
    expect(queue.enqueued).toHaveLength(1);
  });

  it("роутинг обирає адаптер за caps: непідтримувана опція виключає провайдера з ланцюга", async () => {
    const task = await service.submit({
      capability: "image.generate",
      tenantId: "t1",
      sla: "interactive",
      idempotencyKey: "key-ar",
      input: { prompt: "кіт", aspectRatio: "16:9" },
    });
    expect(queue.enqueued[queue.enqueued.length - 1].data.adapterKey).toBe(
      "gemini/image",
    );
    expect(task.remainingChain).toEqual(["openai/image"]);
  });
});
