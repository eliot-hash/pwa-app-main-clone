import { Injectable } from "@nestjs/common";
import { RpcException } from "@nestjs/microservices";
import { status } from "@grpc/grpc-js";
import { randomBytes } from "crypto";
import { InviteRepository } from "./invite.repository";
import {
  ConsumeInviteResultDto,
  CreateInviteDto,
  InviteResponseDto,
  ScopeType,
  ValidateInviteResponseDto,
} from "../../../pwa-shared/src";
import { RolePriority } from "../../../pwa-shared/src/types/org/roles/enums/role.enums";
import { UserPayload } from "../../../pwa-shared/src/types/auth/dto/user-payload.dto";

@Injectable()
export class InviteService {
  constructor(private readonly repo: InviteRepository) {}

  async create(
    dto: CreateInviteDto,
    user: UserPayload,
  ): Promise<InviteResponseDto> {
    const team = await this.repo.findTeam(dto.teamId);
    if (!team) {
      throw new RpcException({
        code: status.NOT_FOUND,
        message: "Team not found",
      });
    }
    const campaignId = team.campaignId;

    await this.assertCampaignOwner(user, campaignId);

    const maxUses = dto.maxUses ?? 1;
    if (maxUses < 1) {
      throw new RpcException({
        code: status.INVALID_ARGUMENT,
        message: "maxUses must be >= 1",
      });
    }

    const role = await this.repo.findRole(dto.roleId);
    if (!role || role.campaignId !== campaignId) {
      throw new RpcException({
        code: status.NOT_FOUND,
        message: "Role not found",
      });
    }

    const token = randomBytes(32).toString("hex");

    const invite = await this.repo.create({
      token,
      campaignId,
      teamId: dto.teamId,
      roleId: dto.roleId,
      maxUses,
      createdById: user.id,
    });

    return this.mapToResponse(invite);
  }

  async findAll(
    user: UserPayload,
  ): Promise<{ invites: InviteResponseDto[]; total: number }> {
    const campaignId = this.resolveCampaignId(user);
    if (!campaignId) {
      throw new RpcException({
        code: status.PERMISSION_DENIED,
        message: "Campaign context required to list invites",
      });
    }
    const invites = await this.repo.findAllByCampaign(campaignId);
    return {
      invites: invites.map((i) => this.mapToResponse(i)),
      total: invites.length,
    };
  }

  /**
   * Public validation. Light-leak guard: any inactive/invalid token yields the
   * same `{ isActive: false }` — never reveals not-found vs revoked vs exhausted.
   */
  async validate(token: string): Promise<ValidateInviteResponseDto> {
    const invite = await this.repo.findByToken(token);
    if (!invite || !this.isActive(invite)) {
      return { isActive: false };
    }
    return {
      isActive: true,
      role: invite.role
        ? { id: invite.role.id, name: invite.role.name }
        : undefined,
      team: invite.team
        ? { id: invite.team.id, name: invite.team.name }
        : undefined,
    };
  }

  /**
   * Consume an invite for a user. Idempotent for OAuth re-tries: if the user is
   * already a member of the invite's campaign, returns the membership info
   * without incrementing usedCount.
   */
  async consume(
    token: string,
    userId: string,
  ): Promise<ConsumeInviteResultDto> {
    const invite = await this.repo.findByToken(token);
    if (!invite) {
      throw new RpcException({
        code: status.FAILED_PRECONDITION,
        message: "Invite inactive or exhausted",
      });
    }

    const existing = await this.repo.findCampaignUser(
      userId,
      invite.campaignId,
    );
    if (existing) {
      return {
        teamId: invite.teamId,
        campaignId: invite.campaignId,
        roleId: invite.roleId,
      };
    }

    return this.repo.consumeAtomic(invite.id, userId);
  }

  async revoke(id: string, user: UserPayload): Promise<InviteResponseDto> {
    const invite = await this.repo.findById(id);
    if (!invite) {
      throw new RpcException({
        code: status.NOT_FOUND,
        message: "Invite not found",
      });
    }

    await this.assertCampaignOwner(user, invite.campaignId);

    const updated = await this.repo.revoke(id, invite.campaignId);
    // Already revoked → return the current state (idempotent).
    return this.mapToResponse(updated ?? invite);
  }

  private isActive(invite: {
    revoked: boolean;
    usedCount: number;
    maxUses: number;
  }) {
    return !invite.revoked && invite.usedCount < invite.maxUses;
  }

  private resolveCampaignId(user: UserPayload): string | undefined {
    return user.scope === ScopeType.CAMPAIGN ? user.contextId : undefined;
  }

  private async assertCampaignOwner(user: UserPayload, campaignId: string) {
    if (user.scope === ScopeType.SYSTEM) return;

    if (user.scope !== ScopeType.CAMPAIGN || user.contextId !== campaignId) {
      throw new RpcException({
        code: status.PERMISSION_DENIED,
        message: "Only the campaign owner can manage invites",
      });
    }

    const priority = await this.repo.getCampaignRolePriority(
      user.id,
      campaignId,
    );
    if (priority > RolePriority.OWNER) {
      throw new RpcException({
        code: status.PERMISSION_DENIED,
        message: "Only the campaign owner can manage invites",
      });
    }
  }

  private mapToResponse(invite: any): InviteResponseDto {
    return {
      id: invite.id,
      token: invite.token,
      inviteUrl: `${process.env.PANEL_PUBLIC_URL ?? ""}/register?inviteToken=${invite.token}`,
      campaignId: invite.campaignId,
      teamId: invite.teamId,
      roleId: invite.roleId,
      maxUses: invite.maxUses,
      usedCount: invite.usedCount,
      revoked: invite.revoked,
      createdAt: invite.createdAt?.toISOString(),
      role: invite.role
        ? { id: invite.role.id, name: invite.role.name }
        : undefined,
      team: invite.team
        ? { id: invite.team.id, name: invite.team.name }
        : undefined,
    };
  }
}
