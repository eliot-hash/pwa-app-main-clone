import {
  Injectable,
  ConflictException,
  ForbiddenException,
  NotFoundException,
} from "@nestjs/common";
import { SharingRepository } from "./sharing.repository";
import {
  ShareWithRoleDto,
  ShareWithUserDto,
  UpdateShareDto,
  ShareType,
} from "../../../pwa-shared/src";
import { ScopeType } from "../../../pwa-shared/src/types/org/roles/enums/scope.enum";
import { UserPayload } from "../../../pwa-shared/src/types/auth/dto/user-payload.dto";

@Injectable()
export class SharingService {
  constructor(private readonly repo: SharingRepository) {}

  async shareWithRole(dto: ShareWithRoleDto, actor: UserPayload) {
    if (actor.scope !== ScopeType.SYSTEM) {
      const actorPriority = await this.repo.getActorPriority(actor.id, actor.scope, actor.contextId);
      const targetPriority = await this.repo.getRolePriority(dto.roleId);

      if (targetPriority === null) throw new NotFoundException("Target role not found");
      if (actorPriority >= targetPriority) {
        throw new ForbiddenException("Cannot share with a role of equal or higher priority");
      }
    }

    const existing = await this.repo.findRoleShare(dto.workingObjectId, dto.roleId);
    if (existing) throw new ConflictException("Role already has access to this object");

    const share = await this.repo.createRoleShareWithCrudRules(
      {
        workingObjectId: dto.workingObjectId,
        roleId: dto.roleId,
        createdByCampaignUserId: dto.createdByCampaignUserId ?? null,
        createdByTeamUserId: dto.createdByTeamUserId ?? null,
        expiresAt: dto.expiresAt ? new Date(dto.expiresAt) : null,
      },
      dto.crudRules,
    );

    return { success: true, shareId: share.id };
  }

  async shareWithUser(dto: ShareWithUserDto, actor: UserPayload) {
    if (actor.scope !== ScopeType.SYSTEM) {
      const actorPriority = await this.repo.getActorPriority(actor.id, actor.scope, actor.contextId);
      const targetPriority = await this.repo.getTargetUserPriority(
        dto.targetUserProfileId,
        actor.scope,
        actor.contextId,
      );

      if (actorPriority >= targetPriority) {
        throw new ForbiddenException("Cannot share with a user of equal or higher priority");
      }
    }

    const existing = await this.repo.findUserShare(dto.workingObjectId, dto.targetUserProfileId);
    if (existing) throw new ConflictException("User already has access to this object");

    const share = await this.repo.createUserShareWithCrudRules(
      {
        workingObjectId: dto.workingObjectId,
        userProfileId: dto.targetUserProfileId,
        createdBy: dto.createdByUserProfileId,
        expiresAt: dto.expiresAt ? new Date(dto.expiresAt) : null,
      },
      dto.crudRules,
    );

    return { success: true, shareId: share.id };
  }

  async getObjectShares(workingObjectId: string) {
    const { roleShares, userShares } = await this.repo.getAllSharesForObject(workingObjectId);

    const mappedRoles = roleShares.map((s) => ({
      id: s.id,
      type: ShareType.ROLE,
      targetId: s.roleId.toString(),
      targetName: s.role.name,
      crudRules: {
        read: s.accessProfile.crudRules!.read,
        update: s.accessProfile.crudRules!.update,
        delete: s.accessProfile.crudRules!.delete,
        create: s.accessProfile.crudRules!.create,
      },
      expiresAt: s.expiresAt?.toISOString() ?? null,
    }));

    const mappedUsers = userShares.map((s) => ({
      id: s.id,
      type: ShareType.USER,
      targetId: s.userProfileId,
      targetName: s.userProfile.username,
      crudRules: {
        read: s.accessProfile.crudRules!.read,
        update: s.accessProfile.crudRules!.update,
        delete: s.accessProfile.crudRules!.delete,
        create: s.accessProfile.crudRules!.create,
      },
      expiresAt: s.expiresAt?.toISOString() ?? null,
    }));

    return { shares: [...mappedRoles, ...mappedUsers] };
  }

  async updateShare(dto: UpdateShareDto) {
    const result = await this.repo.updateShareCrudRules(dto.shareId, dto.type, dto.crudRules);
    if (!result) throw new NotFoundException("Share not found");
    return result;
  }

  async revokeShare(shareId: string, type: ShareType, actor: UserPayload) {
    if (type === ShareType.USER) {
      const share = await this.repo.findUserShareById(shareId);
      if (share && share.createdBy === share.userProfileId && actor.scope !== ScopeType.SYSTEM) {
        throw new ForbiddenException("Cannot revoke the owner's access");
      }
      await this.repo.deleteUserShare(shareId);
    } else {
      await this.repo.deleteRoleShare(shareId);
    }
    return { success: true, shareId };
  }
}
