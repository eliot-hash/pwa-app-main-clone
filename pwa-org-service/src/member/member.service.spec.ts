import { ForbiddenException } from "@nestjs/common";
import { MemberService } from "./member.service";
import { MemberRepository } from "./member.repository";
import { RoleService } from "../roles/role.service";
import { TeamService } from "../team/team.service";
import { CampaignService } from "../campaign/campaign.service";
import { RefreshStore } from "../../../pwa-shared/src/modules/auth/common/refresh.store";
import { ScopeType } from "../../../pwa-shared/src";
import { RolePriority } from "../../../pwa-shared/src/types/org/roles/enums/role.enums";
import { UserPayload } from "../../../pwa-shared/src/types/auth/dto/user-payload.dto";

const CAMPAIGN_ID = "campaign-1";

describe("MemberService.updateMemberRole", () => {
  let service: MemberService;
  let memberRepo: jest.Mocked<MemberRepository>;
  let refreshStore: jest.Mocked<RefreshStore>;

  const ownerUser = {
    id: "owner-1",
    scope: ScopeType.CAMPAIGN,
    contextId: CAMPAIGN_ID,
    username: "owner",
    email: "owner@test.com",
  } as UserPayload;

  beforeEach(() => {
    memberRepo = {
      getRolePriorityById: jest.fn(),
      getActorCampaignRolePriority: jest.fn(),
      findMemberCampaignId: jest.fn(),
      updateMemberRole: jest.fn(),
    } as unknown as jest.Mocked<MemberRepository>;

    refreshStore = {
      revoke: jest.fn(),
    } as unknown as jest.Mocked<RefreshStore>;

    service = new MemberService(
      memberRepo,
      {} as RoleService,
      {} as TeamService,
      {} as CampaignService,
      refreshStore,
      {} as any,
    );
  });

  it("updates both memberships and force-logs-out the member", async () => {
    memberRepo.getRolePriorityById.mockResolvedValue(RolePriority.MEMBER);
    memberRepo.getActorCampaignRolePriority.mockResolvedValue(
      RolePriority.OWNER,
    );

    await service.updateMemberRole(
      { userId: "member-1", roleId: 50 },
      ownerUser,
    );

    expect(memberRepo.updateMemberRole).toHaveBeenCalledWith(
      "member-1",
      50,
      CAMPAIGN_ID,
    );
    // Force logout — refresh token is revoked from Redis.
    expect(refreshStore.revoke).toHaveBeenCalledWith("member-1");
  });

  it("forbids assigning a role more privileged than the actor's own", async () => {
    // Target priority lower number (OWNER=20) than actor (MEMBER=50) → forbidden.
    memberRepo.getRolePriorityById.mockResolvedValue(RolePriority.OWNER);
    memberRepo.getActorCampaignRolePriority.mockResolvedValue(
      RolePriority.MEMBER,
    );

    await expect(
      service.updateMemberRole({ userId: "member-1", roleId: 20 }, ownerUser),
    ).rejects.toBeInstanceOf(ForbiddenException);

    expect(memberRepo.updateMemberRole).not.toHaveBeenCalled();
    expect(refreshStore.revoke).not.toHaveBeenCalled();
  });

  it("SYSTEM actor bypasses the priority check and resolves the campaign", async () => {
    const systemUser = { id: "root", scope: ScopeType.SYSTEM } as UserPayload;
    memberRepo.getRolePriorityById.mockResolvedValue(RolePriority.OWNER);
    memberRepo.findMemberCampaignId.mockResolvedValue(CAMPAIGN_ID);

    await service.updateMemberRole(
      { userId: "member-1", roleId: 20 },
      systemUser,
    );

    expect(memberRepo.getActorCampaignRolePriority).not.toHaveBeenCalled();
    expect(memberRepo.findMemberCampaignId).toHaveBeenCalledWith("member-1");
    expect(memberRepo.updateMemberRole).toHaveBeenCalledWith(
      "member-1",
      20,
      CAMPAIGN_ID,
    );
    expect(refreshStore.revoke).toHaveBeenCalledWith("member-1");
  });
});
