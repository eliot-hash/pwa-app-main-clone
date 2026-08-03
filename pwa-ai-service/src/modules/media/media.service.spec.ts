import { BadRequestException } from "@nestjs/common";
import { MediaService } from "./media.service";
import { makeModuleFixture, stubAdapter } from "../testing/module-fixture";

describe("MediaService", () => {
  const make = () => {
    const f = makeModuleFixture([
      stubAdapter("gemini/image", "image.generate", {
        aspectRatios: ["1:1", "16:9", "9:16"],
      }),
    ]);
    return { ...f, service: new MediaService(f.tasks) };
  };

  it("пресет мапиться на aspectRatio, задача йде в interactive-чергу gemini", async () => {
    const { service, queue, artifacts } = make();
    await service.generate({ tenantId: "t1", prompt: "кіт", preset: "banner" });
    expect(queue.enqueued[0].queueName).toBe("q.gemini.image.interactive");
    const input = await artifacts.getJson<{ aspectRatio: string }>(
      queue.enqueued[0].data.inputRef,
    );
    expect(input.aspectRatio).toBe("16:9");
  });

  it('ідемпотентність від нормалізованого промпту: "кіт " і "кіт" не коштують удвічі', async () => {
    const { service, queue } = make();
    const a = await service.generate({
      tenantId: "t1",
      prompt: "кіт  у   скафандрі ",
      preset: "icon",
    });
    const b = await service.generate({
      tenantId: "t1",
      prompt: "кіт у скафандрі",
      preset: "icon",
    });
    expect(b.id).toBe(a.id);
    expect(queue.enqueued).toHaveLength(1);
  });

  it("порожній промпт і невідомий пресет — відмова до створення задачі", async () => {
    const { service, queue } = make();
    await expect(
      service.generate({ tenantId: "t1", prompt: "   ", preset: "banner" }),
    ).rejects.toThrow(BadRequestException);
    await expect(
      service.generate({
        tenantId: "t1",
        prompt: "кіт",
        preset: "billboard" as never,
      }),
    ).rejects.toThrow(BadRequestException);
    expect(queue.enqueued).toHaveLength(0);
  });
});
