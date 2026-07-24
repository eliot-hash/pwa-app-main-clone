import { Injectable } from "@nestjs/common";
import { Prisma, PrismaService } from "../../../pwa-prisma/src";
import {
  MemberFilterQueryDto,
  PaginationQueryDto,
  ScopeType,
} from "../../../pwa-shared/src";

@Injectable()
export class MemberRepository {
  constructor(private readonly prisma: PrismaService) {}

  async findAll(
    pagination: PaginationQueryDto,
    filters: MemberFilterQueryDto & {
      userScope?: ScopeType;
      userContextId?: string;
      excludeUserId?: string;
    },
  ) {
    const { take, skip } = this.getPaginationParams(pagination);
    const {
      search,
      roleId,
      teamId,
      orgId,
      userScope,
      userContextId,
      excludeUserId,
    } = filters;

    const andConditions: Prisma.UserProfileWhereInput[] = [];

    if (excludeUserId) {
      andConditions.push({ id: { not: excludeUserId } });
    }

    if (search) {
      andConditions.push({
        OR: [
          { email: { contains: search, mode: "insensitive" } },
          { username: { contains: search, mode: "insensitive" } },
        ],
      });
    }

    if (roleId) {
      andConditions.push({
        OR: [
          { orgUser: { roleId: Number(roleId) } },
          { teamUser: { roleId: Number(roleId) } },
        ],
      });
    }

    if (teamId || userScope === ScopeType.TEAM) {
      const targetTeamId = teamId || userContextId;
      if (targetTeamId) {
        andConditions.push({
          teamUser: { teamId: targetTeamId },
        });
      }
    } else if (orgId || userScope === ScopeType.CAMPAIGN) {
      const targetOrganizationId = orgId || userContextId;
      if (targetOrganizationId) {
        andConditions.push({
          OR: [
            { orgUser: { orgId: targetOrganizationId } },
            { teamUser: { team: { orgId: targetOrganizationId } } },
          ],
        });
      }
    } else if (userScope === ScopeType.SYSTEM) {
      andConditions.push({
        OR: [{ orgUser: { isNot: null } }, { teamUser: { isNot: null } }],
      });
    }

    const where: Prisma.UserProfileWhereInput = { AND: andConditions };
    const [items, total] = await Promise.all([
      this.prisma.userProfile.findMany({
        where,
        take,
        skip,
        orderBy: { createdAt: "desc" },
        include: {
          orgUser: {
            include: {
              role: true,
              organization: { select: { id: true, name: true } },
            },
          },
          teamUser: {
            include: {
              role: true,
              team: {
                include: {
                  organization: { select: { name: true, id: true } },
                },
              },
            },
          },
        },
      }),
      this.prisma.userProfile.count({ where }),
    ]);

    return { items, total };
  }

  async findById(id: string) {
    return this.prisma.userProfile.findUnique({
      where: { id },
      include: {
        orgUser: {
          include: {
            role: true,
            organization: { select: { id: true, name: true } },
          },
        },
        teamUser: {
          include: {
            role: true,
            team: {
              include: {
                organization: { select: { name: true, id: true } },
              },
            },
          },
        },
      },
    });
  }

  private getPaginationParams(pagination?: PaginationQueryDto) {
    return {
      take: Number(pagination?.limit) || 10,
      skip: Number(pagination?.offset) || 0,
    };
  }

  async deleteUser(userId: string) {
    return this.prisma.$transaction(async (tx) => {
      await tx.systemUser.deleteMany({ where: { userProfileId: userId } });
      await tx.organizationUser.deleteMany({ where: { userProfileId: userId } });
      await tx.teamUser.deleteMany({ where: { userProfileId: userId } });
      await tx.userProfile.delete({ where: { id: userId } });
    });
  }

  async updateUser(
    userId: string,
    data: { email?: string; passwordHash?: string },
  ) {
    return this.prisma.userProfile.update({
      where: { id: userId },
      data,
    });
  }

  async getActorOrganizationRolePriority(
    userId: string,
    orgId: string,
  ): Promise<number> {
    const cu = await this.prisma.organizationUser.findFirst({
      where: { userProfileId: userId, orgId },
      select: { role: { select: { priority: true } } },
    });
    return cu?.role?.priority ?? 999;
  }

  async getRolePriorityById(roleId: number): Promise<number> {
    const role = await this.prisma.role.findUnique({
      where: { id: roleId },
      select: { priority: true },
    });
    return role?.priority ?? 999;
  }

  async findOwnedOrganization(userId: string) {
    return this.prisma.organization.findFirst({
      where: { legalOwnerId: userId },
      select: { id: true, name: true },
    });
  }

  async findMemberOrganizationId(userId: string): Promise<string | null> {
    const orgUser = await this.prisma.organizationUser.findFirst({
      where: { userProfileId: userId },
      select: { orgId: true },
    });
    if (orgUser) return orgUser.orgId;

    const teamUser = await this.prisma.teamUser.findFirst({
      where: { userProfileId: userId },
      select: { team: { select: { orgId: true } } },
    });
    return teamUser?.team?.orgId ?? null;
  }

  async updateMemberRole(userId: string, roleId: number, orgId: string) {
    return this.prisma.$transaction([
      this.prisma.organizationUser.updateMany({
        where: { userProfileId: userId, orgId },
        data: { roleId },
      }),
      this.prisma.teamUser.updateMany({
        where: { userProfileId: userId, team: { orgId } },
        data: { roleId },
      }),
    ]);
  }
}
