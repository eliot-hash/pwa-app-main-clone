import { BadRequestException } from "@nestjs/common";
import { CommentsService } from "./comments.service";
import { makeModuleFixture, stubAdapter } from "../testing/module-fixture";

describe("CommentsService", () => {
  const make = () => {
    const f = makeModuleFixture([
      stubAdapter("n8n/comments", "comments.generate"),
    ]);
    return { ...f, service: new CommentsService(f.tasks) };
  };

  const valid = {
    tenantId: "t1",
    subject: "Lucky App",
    locale: "uk",
    count: 5,
  };

  it("ставить задачу в чергу n8n за замовчуванням зі standard SLA", async () => {
    const { service, queue } = make();
    const task = await service.generate(valid);
    expect(task.status).toBe("running");
    expect(queue.enqueued[0].queueName).toBe("q.n8n.comments.standard");
    expect(queue.enqueued[0].data.capability).toBe("comments.generate");
  });

  it("той самий нормалізований запит — той самий task, без другого джоба", async () => {
    const { service, queue } = make();
    const first = await service.generate(valid);
    const second = await service.generate({
      ...valid,
      subject: "  Lucky   App ", // нормалізація пробілів
    });
    expect(second.id).toBe(first.id);
    expect(queue.enqueued).toHaveLength(1);
  });

  it("відхиляє порожній subject і count поза [1, 50] ДО створення задачі", async () => {
    const { service, queue } = make();
    await expect(service.generate({ ...valid, subject: "  " })).rejects.toThrow(
      BadRequestException,
    );
    await expect(service.generate({ ...valid, count: 0 })).rejects.toThrow(
      BadRequestException,
    );
    await expect(service.generate({ ...valid, count: 51 })).rejects.toThrow(
      BadRequestException,
    );
    await expect(service.generate({ ...valid, count: 2.5 })).rejects.toThrow(
      BadRequestException,
    );
    expect(queue.enqueued).toHaveLength(0);
  });

  it("інший tone — інший ключ ідемпотентності, окрема задача", async () => {
    const { service, queue } = make();
    await service.generate(valid);
    await service.generate({ ...valid, tone: "positive" });
    expect(queue.enqueued).toHaveLength(2);
  });
});
