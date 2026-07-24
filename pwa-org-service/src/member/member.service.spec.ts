import { BadRequestException, ForbiddenException } from "@nestjs/common";
import { MemberService } from "./member.service";
import { MemberRepository } from "./member.repository";
import { RefreshStore } from "../../../pwa-shared/src/modules/auth/common/refresh.store";
import { ScopeType } from "../../../pwa-shared/src";
import { RolePriority } from "../../../pwa-shared/src/types/org/roles/enums/role.enums";
import { UserPayload } from "../../../pwa-shared/src/types/auth/dto/user-payload.dto";

const CAMPAIGN_ID = "organization-1";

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
      getActorOrganizationRolePriority: jest.fn(),
      findMemberOrganizationId: jest.fn(),
      updateMemberRole: jest
        .fn()
        .mockResolvedValue([{ count: 1 }, { count: 0 }]),
    } as unknown as jest.Mocked<MemberRepository>;

    refreshStore = {
      revoke: jest.fn(),
    } as unknown as jest.Mocked<RefreshStore>;

    service = new MemberService(memberRepo, refreshStore, {} as any);
  });

  it("updates both memberships and force-logs-out the member", async () => {
    memberRepo.getRolePriorityById.mockResolvedValue(RolePriority.MEMBER);
    memberRepo.getActorOrganizationRolePriority.mockResolvedValue(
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
    memberRepo.getActorOrganizationRolePriority.mockResolvedValue(
      RolePriority.MEMBER,
    );

    await expect(
      service.updateMemberRole({ userId: "member-1", roleId: 20 }, ownerUser),
    ).rejects.toBeInstanceOf(ForbiddenException);

    expect(memberRepo.updateMemberRole).not.toHaveBeenCalled();
    expect(refreshStore.revoke).not.toHaveBeenCalled();
  });

  it("rejects and does NOT force-logout when the target isn't in the actor's organization", async () => {
    memberRepo.getRolePriorityById.mockResolvedValue(RolePriority.MEMBER);
    memberRepo.getActorOrganizationRolePriority.mockResolvedValue(
      RolePriority.OWNER,
    );
    memberRepo.updateMemberRole.mockResolvedValue([{ count: 0 }, { count: 0 }]);

    await expect(
      service.updateMemberRole({ userId: "stranger-1", roleId: 50 }, ownerUser),
    ).rejects.toBeInstanceOf(BadRequestException);

    expect(refreshStore.revoke).not.toHaveBeenCalled();
  });

  it("SYSTEM actor bypasses the priority check and resolves the organization", async () => {
    const systemUser = { id: "root", scope: ScopeType.SYSTEM } as UserPayload;
    memberRepo.getRolePriorityById.mockResolvedValue(RolePriority.OWNER);
    memberRepo.findMemberOrganizationId.mockResolvedValue(CAMPAIGN_ID);

    await service.updateMemberRole(
      { userId: "member-1", roleId: 20 },
      systemUser,
    );

    expect(memberRepo.getActorOrganizationRolePriority).not.toHaveBeenCalled();
    expect(memberRepo.findMemberOrganizationId).toHaveBeenCalledWith("member-1");
    expect(memberRepo.updateMemberRole).toHaveBeenCalledWith(
      "member-1",
      20,
      CAMPAIGN_ID,
    );
    expect(refreshStore.revoke).toHaveBeenCalledWith("member-1");
  });
});
