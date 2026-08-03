import { BonusPresetRepository } from "./bonus-preset.repository";
import { PrismaService } from "../../../pwa-prisma/src";

const PRESET_ID = "bonus-preset-repository-spec-1";

describe("BonusPresetRepository.update — empty payloads never write", () => {
  let tx: {
    bonusPresetContent: { deleteMany: jest.Mock; createMany: jest.Mock };
    bonusPreset: { update: jest.Mock; findUniqueOrThrow: jest.Mock };
  };
  let repo: BonusPresetRepository;

  const updatedData = () => tx.bonusPreset.update.mock.calls[0][0].data;

  beforeEach(() => {
    tx = {
      bonusPresetContent: {
        deleteMany: jest.fn().mockResolvedValue({ count: 0 }),
        createMany: jest.fn().mockResolvedValue({ count: 0 }),
      },
      bonusPreset: {
        update: jest.fn().mockResolvedValue({ id: PRESET_ID }),
        findUniqueOrThrow: jest.fn().mockResolvedValue({ id: PRESET_ID }),
      },
    };

    const prisma = {
      $transaction: jest.fn((run: (client: typeof tx) => unknown) => run(tx)),
    } as unknown as PrismaService;

    repo = new BonusPresetRepository(prisma);
  });

  it("a name-only update touches neither contents nor assetSlots", async () => {
    await repo.update(PRESET_ID, { name: "renamed" });

    expect(tx.bonusPresetContent.deleteMany).not.toHaveBeenCalled();
    expect(tx.bonusPresetContent.createMany).not.toHaveBeenCalled();
    expect(updatedData()).toEqual({ name: "renamed" });
  });

  it("an empty contents list does not delete the existing locales", async () => {
    await repo.update(PRESET_ID, { name: "renamed", contents: [] });

    expect(tx.bonusPresetContent.deleteMany).not.toHaveBeenCalled();
    expect(tx.bonusPresetContent.createMany).not.toHaveBeenCalled();
  });

  it("an empty assetSlots map does not overwrite the stored artwork", async () => {
    await repo.update(PRESET_ID, { name: "renamed", assetSlots: {} });

    expect(updatedData()).not.toHaveProperty("assetSlots");
  });

  it("a populated contents list replaces every locale", async () => {
    await repo.update(PRESET_ID, {
      contents: [
        { locale: "en", isDefault: true, bonus: { spinButtonText: "SPIN" } },
        { locale: "es", bonus: { spinButtonText: "GIRAR" } },
      ],
    });

    expect(tx.bonusPresetContent.deleteMany).toHaveBeenCalledWith({
      where: { bonusPresetId: PRESET_ID },
    });
    expect(tx.bonusPresetContent.createMany).toHaveBeenCalledWith({
      data: [
        {
          bonusPresetId: PRESET_ID,
          locale: "en",
          isDefault: true,
          bonus: { spinButtonText: "SPIN" },
        },
        {
          bonusPresetId: PRESET_ID,
          locale: "es",
          isDefault: false,
          bonus: { spinButtonText: "GIRAR" },
        },
      ],
    });
  });

  it("a populated assetSlots map is written", async () => {
    await repo.update(PRESET_ID, {
      assetSlots: { background: "https://cdn.example.com/bg.png" },
    });

    expect(updatedData().assetSlots).toEqual({
      background: "https://cdn.example.com/bg.png",
    });
  });

  it("an asset slot cleared to an empty string is still written", async () => {
    await repo.update(PRESET_ID, { assetSlots: { background: "" } });

    expect(updatedData().assetSlots).toEqual({ background: "" });
  });
});
