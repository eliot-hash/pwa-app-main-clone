import {
  AiJobData,
  CapabilityAdapter,
  CapabilityId,
} from "../../core/contracts";
import { InMemoryArtifactStore } from "../../core/artifacts/artifact.store";
import { AdapterRegistry } from "../../core/registry/adapter-registry";
import { CapabilityRouter } from "../../core/routing/router";
import { JobQueuePort } from "../../core/queue/job-queue.port";
import { InMemoryTaskRepository } from "../../core/dispatch/task.repository";
import { TaskService } from "../../core/dispatch/task.service";

/** Спільна обвʼязка для тестів прикладних модулів: реальний TaskService
 *  на in-memory інфраструктурі, черга — шпигун. */
export class SpyQueue implements JobQueuePort {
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

export function stubAdapter(
  key: string,
  capabilityId: CapabilityId,
  caps: CapabilityAdapter<any, any>["caps"] = {},
): CapabilityAdapter<any, any> {
  return {
    key,
    capabilityId,
    model: `${key}-model`,
    caps,
    execute: () => Promise.resolve({}),
  };
}

export function makeModuleFixture(adapters: CapabilityAdapter<any, any>[]) {
  const registry = new AdapterRegistry();
  adapters.forEach((a) => registry.register(a));
  const queue = new SpyQueue();
  const artifacts = new InMemoryArtifactStore();
  const repo = new InMemoryTaskRepository();
  const tasks = new TaskService(
    repo,
    artifacts,
    queue,
    new CapabilityRouter(registry),
  );
  return { registry, queue, artifacts, repo, tasks };
}
