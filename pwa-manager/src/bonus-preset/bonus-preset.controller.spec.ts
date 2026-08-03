import { BonusPresetController } from "./bonus-preset.controller";
import { BonusPresetService } from "./bonus-preset.service";
import { UserPayload } from "../../../pwa-shared/src/types/auth/dto/user-payload.dto";
import { ScopeType } from "../../../pwa-shared/src/types/org/roles/enums/scope.enum";

const user = {
  id: "bonus-preset-controller-spec-user",
  scope: ScopeType.TEAM,
  contextId: "team-1",
  orgId: "org-1",
  username: "spec",
  email: "spec@test.com",
} as unknown as UserPayload;

describe("BonusPresetController — proto3 collections without presence", () => {
  let service: { create: jest.Mock; update: jest.Mock };
  let controller: BonusPresetController;

  beforeEach(() => {
    service = { create: jest.fn(), update: jest.fn() };
    controller = new BonusPresetController(
      service as unknown as BonusPresetService,
    );
  });

  describe("update", () => {
    it("drops an empty assetSlots map and an empty contents list", () => {
      controller.update(
        { id: "preset-1", name: "renamed", assetSlots: {}, contents: [] },
        user,
      );

      const [, dto] = service.update.mock.calls[0];
      expect(dto.assetSlots).toBeUndefined();
      expect(dto.contents).toBeUndefined();
      expect(dto.name).toBe("renamed");
    });

    it("keeps a populated assetSlots map", () => {
      controller.update(
        {
          id: "preset-1",
          assetSlots: { background: "https://cdn.example.com/bg.png" },
        },
        user,
      );

      const [, dto] = service.update.mock.calls[0];
      expect(dto.assetSlots).toEqual({
        background: "https://cdn.example.com/bg.png",
      });
    });

    it("keeps a populated contents list and parses its bonus json", () => {
      controller.update(
        {
          id: "preset-1",
          contents: [
            {
              locale: "en",
              isDefault: true,
              bonus: JSON.stringify({ spinButtonText: "SPIN" }),
            } as never,
          ],
        },
        user,
      );

      const [, dto] = service.update.mock.calls[0];
      expect(dto.contents).toHaveLength(1);
      expect(dto.contents[0].bonus).toEqual({ spinButtonText: "SPIN" });
    });

    it("parses the config json string", () => {
      controller.update(
        { id: "preset-1", config: JSON.stringify({ spinCount: 2 }) },
        user,
      );

      const [, dto] = service.update.mock.calls[0];
      expect(dto.config).toEqual({ spinCount: 2 });
    });

    it("passes the id separately from the payload", () => {
      controller.update({ id: "preset-1", name: "renamed" }, user);

      const [id, dto] = service.update.mock.calls[0];
      expect(id).toBe("preset-1");
      expect(dto.id).toBeUndefined();
    });
  });

  describe("create", () => {
    it("leaves empty collections in place so required fields still fail validation", () => {
      controller.create(
        { name: "new", gameType: "WHEEL", assetSlots: {}, contents: [] },
        user,
      );

      const [dto] = service.create.mock.calls[0];
      expect(dto.assetSlots).toEqual({});
      expect(dto.contents).toEqual([]);
    });
  });
});
