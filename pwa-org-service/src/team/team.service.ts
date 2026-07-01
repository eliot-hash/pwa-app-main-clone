import { BadRequestException, Injectable } from "@nestjs/common";
import { RpcException } from "@nestjs/microservices";
import { status } from "@grpc/grpc-js";
import { TeamRepository } from "./team.repository";
import { RoleService } from "../roles/role.service";
import { Prisma } from "../../../pwa-prisma/src";
import {
  AddMemberDto,
  CreateTeamDto,
  PaginationQueryDto,
  RemoveMemberDto,
  ScopeType,
  TeamFilterQueryDto,
  UpdateTeamDto,
} from "../../../pwa-shared/src";
import { RolePriority } from "../../../pwa-shared/src/types/org/roles/enums/role.enums";
import { UserPayload } from "../../../pwa-shared/src/types/auth/dto/user-payload.dto";

@Injectable()
export class TeamService {
  constructor(
    private readonly repo: TeamRepository,
    private readonly roleService: RoleService,
  ) {}

  async create(dto: CreateTeamDto, user: UserPayload) {
    const duplicate = await this.repo.findByNameInCampaign(
      dto.name,
      dto.campaignId,
    );
    if (duplicate) {
      throw new RpcException({
        code: status.ALREADY_EXISTS,
        message: `Team with name "${dto.name}" already exists in this campaign`,
      });
    }

    const team = await this.repo.createTeamTransaction({
      name: dto.name,
      campaignId: dto.campaignId,
    });

    const full = await this.repo.findById(team.id);
    return this.mapToResponse(full);
  }

  async findOne(id: string, user: UserPayload) {
    const team = await this.repo.findById(id);
    if (!team) throw new RpcException({ code: 5, message: "Team not found" });

    if (
      user.scope === ScopeType.CAMPAIGN &&
      user.contextId !== team.campaignId
    ) {
      throw new RpcException({
        code: 5,
        message: "Access to this team is denied",
      });
    }
    if (user.scope === ScopeType.TEAM && user.contextId !== team.id) {
      throw new RpcException({
        code: 5,
        message: "Access to this team is denied",
      });
    }

    return this.mapToResponse(team);
  }

  async update(dto: UpdateTeamDto, user: UserPayload) {
    const team = await this.repo.findById(dto.id);
    if (!team) throw new RpcException({ code: 5, message: "Team not found" });

    if (
      user.scope === ScopeType.CAMPAIGN &&
      user.contextId !== team.campaignId
    ) {
      throw new RpcException({
        code: 5,
        message: "Access to this team is denied",
      });
    }
    if (user.scope === ScopeType.TEAM && user.contextId !== team.id) {
      throw new RpcException({
        code: 5,
        message: "Access to this team is denied",
      });
    }

    const updateData: Prisma.TeamUncheckedUpdateInput = {};
    if (dto.name && dto.name.trim() !== "" && dto.name !== team.name) {
      const duplicate = await this.repo.findByNameInCampaign(
        dto.name,
        team.campaignId,
        team.id,
      );
      if (duplicate) {
        throw new RpcException({
          code: status.ALREADY_EXISTS,
          message: `Team with name "${dto.name}" already exists in this campaign`,
        });
      }
      updateData.name = dto.name;
    }

    await this.repo.update(dto.id, updateData);

    const fullTeam = await this.repo.findById(dto.id);
    return this.mapToResponse(fullTeam);
  }

  async delete(id: string, user: UserPayload) {
    const team = await this.repo.findById(id);
    if (!team) throw new RpcException({ code: 5, message: "Team not found" });

    if (
      user.scope === ScopeType.CAMPAIGN &&
      user.contextId !== team.campaignId
    ) {
      throw new RpcException({
        code: 5,
        message: "Access to this team is denied",
      });
    }
    if (user.scope === ScopeType.TEAM && user.contextId !== team.id) {
      throw new RpcException({
        code: 5,
        message: "Access to this team is denied",
      });
    }

    await this.repo.delete(id, team.campaignId);
    return {};
  }

  async findAll(
    pagination: PaginationQueryDto,
    filters: TeamFilterQueryDto,
    user: UserPayload,
  ) {
    const where: Prisma.TeamWhereInput = {};

    if (user.scope === ScopeType.CAMPAIGN) {
      where.campaignId = user.contextId;
    } else if (user.scope === ScopeType.TEAM) {
      where.id = user.contextId;
    } else if (user.scope === ScopeType.SYSTEM) {
      if (filters.campaignId) {
        where.campaignId = filters.campaignId;
      }
    }

    if (filters.search) {
      where.name = {
        contains: filters.search,
        mode: "insensitive",
      };
    }

    const { items, total } = await this.repo.findAll(pagination, where);

    return {
      teams: items.map((t) => this.mapToResponse(t)),
      total,
    };
  }

  /**
   * Adds an EXISTING member to a team. Guarded to teamless members only —
   * `findMember` checks for any team membership regardless of `dto.teamId`,
   * so this can never move someone out of another team (that's a deliberate
   * design boundary, not a bug: cross-team transfer isn't supported here).
   */
  async addMemberToTeam(dto: AddMemberDto, user: UserPayload) {
    const team = await this.repo.findById(dto.teamId);
    if (!team) throw new BadRequestException("Team not found");

    if (
      user.scope === ScopeType.CAMPAIGN &&
      user.contextId !== team.campaignId
    ) {
      throw new RpcException({
        code: 5,
        message: "Access to this team is denied",
      });
    }
    if (user.scope === ScopeType.TEAM && user.contextId !== team.id) {
      throw new RpcException({
        code: 5,
        message: "Access to this team is denied",
      });
    }

    const existing = await this.repo.findMember(dto.teamId, dto.userId);
    if (existing) throw new BadRequestException("User already in a team");

    let roleId = dto.roleId;
    if (!roleId) {
      const role = await this.roleService.findByPriorityAndContext(
        RolePriority.MEMBER,
        ScopeType.CAMPAIGN,
        team.campaignId,
      );
      if (!role)
        throw new BadRequestException("Default Media Buyer role not found");
      roleId = role.id;
    }

    const member = await this.repo.addMember(
      {
        teamId: dto.teamId,
        userProfileId: dto.userId,
        roleId: roleId,
      },
      user.scope,
    );

    return {
      id: member.userProfileId,
      scope: user.scope,
      email: user.email,
      username: user.username,
    };
  }

  async removeMember(dto: RemoveMemberDto, user: UserPayload) {
    const team = await this.repo.findById(dto.teamId);
    if (!team) throw new BadRequestException("Team not found");

    if (
      user.scope === ScopeType.CAMPAIGN &&
      user.contextId !== team.campaignId
    ) {
      throw new RpcException({
        code: 5,
        message: "Access to this team is denied",
      });
    }
    if (user.scope === ScopeType.TEAM && user.contextId !== team.id) {
      throw new RpcException({
        code: 5,
        message: "Access to this team is denied",
      });
    }

    const member = await this.repo.findMember(dto.teamId, dto.userId);
    if (!member) throw new BadRequestException("Member not found in this team");

    await this.repo.removeMember(dto.userId);
    return {};
  }

  private mapToResponse(team: any) {
    return {
      id: team.id,
      name: team.name,
      campaignId: team.campaignId,
      createdAt: team.createdAt?.toISOString(),
      members: team.members
        ? team.members.map((m: any) => ({
            id: m.profile.id,
            email: m.profile.email,
            role: m.role?.name,
            scope: m.profile.scope,
            teamId: m.teamId,
            campaignId: team.campaignId,
            username: m.profile.username,
          }))
        : [],
    };
  }
}
