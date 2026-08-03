import { Queue } from "bullmq";
import Redis from "ioredis";
import { AiJobData } from "../contracts";

/** Порт черги, щоб dispatch тестувався без Redis. */
export interface JobQueuePort {
  enqueue(
    queueName: string,
    jobId: string,
    data: AiJobData,
    opts?: { delayMs?: number },
  ): Promise<void>;
}

export const JOB_QUEUE = Symbol("JOB_QUEUE");

export class BullJobQueue implements JobQueuePort {
  private readonly queues = new Map<string, Queue>();

  constructor(private readonly connection: Redis) {}

  async enqueue(
    queueName: string,
    jobId: string,
    data: AiJobData,
    opts?: { delayMs?: number },
  ): Promise<void> {
    let queue = this.queues.get(queueName);
    if (!queue) {
      queue = new Queue(queueName, {
        connection: this.connection,
        defaultJobOptions: {
          attempts: 3,
          backoff: { type: "jittered" },
          // не 'true': інакше зникає вікно дедуплікації спроб (розділ 5)
          removeOnComplete: { age: 3600, count: 10_000 },
          removeOnFail: { age: 24 * 3600 },
        },
      });
      this.queues.set(queueName, queue);
    }
    await queue.add("ai-job", data, { jobId, delay: opts?.delayMs });
  }

  async close(): Promise<void> {
    await Promise.all([...this.queues.values()].map((q) => q.close()));
  }
}
