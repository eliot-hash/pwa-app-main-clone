import { RpcException } from "@nestjs/microservices";
import { status } from "@grpc/grpc-js";
import { PwaManagerCoreService } from "./pwa-manager.core.service";
import { PwaManagerRepository } from "./pwa-manager.repository";
import { PwaSagaOrchestrator } from "./pwa-saga.orchestrator";
import { RouterCacheInvalidator } from "./router-cache.invalidator";
import { CreateAppDto } from "../../../pwa-shared/src";
import { UserPayload } from "../../../pwa-shared/src/types/auth/dto/user-payload.dto";
import { ScopeType } from "../../../pwa-shared/src/types/org/roles/enums/scope.enum";

const ORG_ID = "assign-spec-org";
const TEAM_ID = "assign-spec-team";
const PRESET_ID = "assign-spec-preset";
const REACHED_CREATE = "reached repo.createApp";

const userOf = (
  scope: ScopeType,
  ids: { contextId?: string; orgId?: string },
): UserPayload =>
  ({
    id: "assign-spec-user",
    scope,
    username: "spec",
    email: "spec@test.com",
    ...ids,
  }) as unknown as UserPayload;

const dto = {
  name: "Spec App",
  domainId: "assign-spec-domain",
  bonusPresetId: PRESET_ID,
} as unknown as CreateAppDto;

const rpcErrorOf = async (run: () => Promise<unknown>) => {
  try {
    await run();
  } catch (error) {
    if (error instanceof RpcException) {
      return error.getError() as { code: number; message: string };
    }
    throw error;
  }
  throw new Error("expected the call to reject");
};

describe("PwaManagerCoreService — assigning a bonus preset to an app", () => {
  let repo: {
    findBonusPresetById: jest.Mock;
    createApp: jest.Mock;
    findActiveSplitForDomain: jest.Mock;
  };
  let service: PwaManagerCoreService;

  const givenPresetOwnedBy = (orgId: string) =>
    repo.findBonusPresetById.mockResolvedValue({ id: PRESET_ID, orgId });

  beforeEach(() => {
    repo = {
      findBonusPresetById: jest.fn(),
      createApp: jest.fn().mockRejectedValue(new Error(REACHED_CREATE)),
      // createApp also refuses a domain held by a live split; this spec is
      // about presets, so the domain is always free here.
      findActiveSplitForDomain: jest.fn().mockResolvedValue(null),
    };

    service = new PwaManagerCoreService(
      repo as unknown as PwaManagerRepository,
      {} as PwaSagaOrchestrator,
      {} as RouterCacheInvalidator,
    );
  });

  it("lets a team member use a preset owned by their organization", async () => {
    givenPresetOwnedBy(ORG_ID);

    await expect(
      service.createApp(
        dto,
        userOf(ScopeType.TEAM, { contextId: TEAM_ID, orgId: ORG_ID }),
      ),
    ).rejects.toThrow(REACHED_CREATE);
  });

  it("does not accept the team id as the actor's organization", async () => {
    givenPresetOwnedBy(TEAM_ID);

    const error = await rpcErrorOf(() =>
      service.createApp(
        dto,
        userOf(ScopeType.TEAM, { contextId: TEAM_ID, orgId: ORG_ID }),
      ),
    );

    expect(error.code).toBe(status.PERMISSION_DENIED);
    expect(repo.createApp).not.toHaveBeenCalled();
  });

  it("rejects a preset owned by another organization", async () => {
    givenPresetOwnedBy("some-other-org");

    const error = await rpcErrorOf(() =>
      service.createApp(
        dto,
        userOf(ScopeType.TEAM, { contextId: TEAM_ID, orgId: ORG_ID }),
      ),
    );

    expect(error.code).toBe(status.PERMISSION_DENIED);
    expect(repo.createApp).not.toHaveBeenCalled();
  });

  it("falls back to contextId when the token carries no orgId", async () => {
    givenPresetOwnedBy(ORG_ID);

    await expect(
      service.createApp(dto, userOf(ScopeType.TEAM, { contextId: ORG_ID })),
    ).rejects.toThrow(REACHED_CREATE);
  });

  it("lets a campaign user use a preset of their own organization", async () => {
    givenPresetOwnedBy(ORG_ID);

    await expect(
      service.createApp(
        dto,
        userOf(ScopeType.CAMPAIGN, { contextId: ORG_ID, orgId: ORG_ID }),
      ),
    ).rejects.toThrow(REACHED_CREATE);
  });

  it("lets a system user use a preset of any organization", async () => {
    givenPresetOwnedBy("some-other-org");

    await expect(
      service.createApp(dto, userOf(ScopeType.SYSTEM, {})),
    ).rejects.toThrow(REACHED_CREATE);
  });

  it("reports an unknown preset as not found", async () => {
    repo.findBonusPresetById.mockResolvedValue(null);

    const error = await rpcErrorOf(() =>
      service.createApp(
        dto,
        userOf(ScopeType.TEAM, { contextId: TEAM_ID, orgId: ORG_ID }),
      ),
    );

    expect(error.code).toBe(status.NOT_FOUND);
  });

  it("skips the check when no preset is requested", async () => {
    await expect(
      service.createApp(
        { ...dto, bonusPresetId: "" } as unknown as CreateAppDto,
        userOf(ScopeType.TEAM, { contextId: TEAM_ID, orgId: ORG_ID }),
      ),
    ).rejects.toThrow(REACHED_CREATE);

    expect(repo.findBonusPresetById).not.toHaveBeenCalled();
  });
});
