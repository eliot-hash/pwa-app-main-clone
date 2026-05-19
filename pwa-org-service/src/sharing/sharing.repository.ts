import { Injectable } from "@nestjs/common";
import {
  Prisma,
  ShareRole,
  ShareUserProfile,
  PrismaService,
} from "../../../pwa-prisma/src";
import { CrudRulesInput, ScopeType } from "../../../pwa-shared/src";

export type RoleShareWithRelations = Prisma.ShareRoleGetPayload<{
  include: {
    role: true;
    accessProfile: { include: { crudRules: true } };
  };
}>;

export type UserShareWithRelations = Prisma.ShareUserProfileGetPayload<{
  include: {
    userProfile: true;
    accessProfile: { include: { crudRules: true } };
  };
}>;

export interface ObjectSharesResult {
  roleShares: RoleShareWithRelations[];
  userShares: UserShareWithRelations[];
}

@Injectable()
export class SharingRepository {
  constructor(private readonly prisma: PrismaService) {}

  async findRoleShare(workingObjectId: string, roleId: number) {
    return this.prisma.shareRole.findUnique({
      where: {
        roleId_workingObjectId: { workingObjectId, roleId },
      },
    });
  }

  async deleteRoleShare(id: string) {
    return this.prisma.$transaction(async (tx) => {
      const share = await tx.shareRole.delete({ where: { id }, select: { accessProfileId: true } });
      const profile = await tx.accessProfile.delete({
        where: { id: share.accessProfileId },
        select: { crudRulesId: true },
      });
      if (profile.crudRulesId) {
        await tx.crudAccessRules.delete({ where: { id: profile.crudRulesId } });
      }
    });
  }

  async findUserShare(workingObjectId: string, userProfileId: string) {
    return this.prisma.shareUserProfile.findUnique({
      where: {
        userProfileId_workingObjectId: { workingObjectId, userProfileId },
      },
    });
  }

  async findUserShareById(id: string) {
    return this.prisma.shareUserProfile.findUnique({
      where: { id },
      select: { userProfileId: true, createdBy: true },
    });
  }

  async deleteUserShare(id: string) {
    return this.prisma.$transaction(async (tx) => {
      const share = await tx.shareUserProfile.delete({ where: { id }, select: { accessProfileId: true } });
      const profile = await tx.accessProfile.delete({
        where: { id: share.accessProfileId },
        select: { crudRulesId: true },
      });
      if (profile.crudRulesId) {
        await tx.crudAccessRules.delete({ where: { id: profile.crudRulesId } });
      }
    });
  }

  async getAllSharesForObject(workingObjectId: string): Promise<ObjectSharesResult> {
    const now = new Date();

    const [roleShares, userShares] = await Promise.all([
      this.prisma.shareRole.findMany({
        where: {
          workingObjectId,
          OR: [{ expiresAt: null }, { expiresAt: { gt: now } }],
        },
        include: {
          role: true,
          accessProfile: { include: { crudRules: true } },
        },
      }),
      this.prisma.shareUserProfile.findMany({
        where: {
          workingObjectId,
          OR: [{ expiresAt: null }, { expiresAt: { gt: now } }],
        },
        include: {
          userProfile: true,
          accessProfile: { include: { crudRules: true } },
        },
      }),
    ]);

    return { roleShares, userShares };
  }

  async createAccessProfileWithCrudRules(
    crudRules: CrudRulesInput,
    tx?: Prisma.TransactionClient,
  ): Promise<{ id: string }> {
    const client = tx ?? this.prisma;
    const crud = await client.crudAccessRules.create({
      data: { ...crudRules },
    });
    return client.accessProfile.create({
      data: {
        name: `share-${crud.id}`,
        crudRulesId: crud.id,
      },
    });
  }

  async createRoleShareWithCrudRules(
    data: {
      workingObjectId: string;
      roleId: number;
      createdByCampaignUserId?: string | null;
      createdByTeamUserId?: string | null;
      expiresAt?: Date | null;
    },
    crudRules: CrudRulesInput,
  ): Promise<{ id: string }> {
    return this.prisma.$transaction(async (tx) => {
      const accessProfile = await this.createAccessProfileWithCrudRules(crudRules, tx);
      return tx.shareRole.create({
        data: {
          workingObjectId: data.workingObjectId,
          roleId: data.roleId,
          accessProfileId: accessProfile.id,
          createdByCampaignUserId: data.createdByCampaignUserId ?? null,
          createdByTeamUserId: data.createdByTeamUserId ?? null,
          expiresAt: data.expiresAt ?? null,
        },
      });
    });
  }

  async createUserShareWithCrudRules(
    data: {
      workingObjectId: string;
      userProfileId: string;
      createdBy: string;
      expiresAt?: Date | null;
    },
    crudRules: CrudRulesInput,
  ): Promise<{ id: string }> {
    return this.prisma.$transaction(async (tx) => {
      const accessProfile = await this.createAccessProfileWithCrudRules(crudRules, tx);
      return tx.shareUserProfile.create({
        data: {
          workingObjectId: data.workingObjectId,
          userProfileId: data.userProfileId,
          accessProfileId: accessProfile.id,
          createdBy: data.createdBy,
          expiresAt: data.expiresAt ?? null,
        },
      });
    });
  }

  async updateShareCrudRules(shareId: string, type: string, crudRules: CrudRulesInput) {
    const getCrudRulesId = async () => {
      if (type === "ROLE") {
        const share = await this.prisma.shareRole.findUnique({
          where: { id: shareId },
          select: { accessProfile: { select: { crudRulesId: true } } },
        });
        return share?.accessProfile?.crudRulesId ?? null;
      }
      const share = await this.prisma.shareUserProfile.findUnique({
        where: { id: shareId },
        select: { accessProfile: { select: { crudRulesId: true } } },
      });
      return share?.accessProfile?.crudRulesId ?? null;
    };

    const crudRulesId = await getCrudRulesId();
    if (!crudRulesId) return null;

    await this.prisma.crudAccessRules.update({
      where: { id: crudRulesId },
      data: crudRules,
    });

    return { success: true, shareId };
  }

  async getActorPriority(userId: string, scope: ScopeType, contextId?: string): Promise<number> {
    if (scope === ScopeType.SYSTEM) {
      const u = await this.prisma.systemUser.findUnique({
        where: { userProfileId: userId },
        select: { role: { select: { priority: true } } },
      });
      return u?.role?.priority ?? 999;
    }
    if (scope === ScopeType.CAMPAIGN && contextId) {
      const u = await this.prisma.campaignUser.findUnique({
        where: { userProfileId: userId },
        select: { role: { select: { priority: true } } },
      });
      return u?.role?.priority ?? 999;
    }
    if (scope === ScopeType.TEAM && contextId) {
      const u = await this.prisma.teamUser.findUnique({
        where: { userProfileId: userId },
        select: { role: { select: { priority: true } } },
      });
      return u?.role?.priority ?? 999;
    }
    return 999;
  }

  async getRolePriority(roleId: number): Promise<number | null> {
    const role = await this.prisma.role.findUnique({
      where: { id: roleId },
      select: { priority: true },
    });
    return role?.priority ?? null;
  }

  async getTargetUserPriority(
    userProfileId: string,
    scope: ScopeType,
    contextId?: string,
  ): Promise<number> {
    if (scope === ScopeType.SYSTEM) {
      const u = await this.prisma.systemUser.findUnique({
        where: { userProfileId },
        select: { role: { select: { priority: true } } },
      });
      return u?.role?.priority ?? 999;
    }
    if (scope === ScopeType.CAMPAIGN && contextId) {
      const u = await this.prisma.campaignUser.findUnique({
        where: { userProfileId },
        select: { role: { select: { priority: true } } },
      });
      return u?.role?.priority ?? 999;
    }
    if (scope === ScopeType.TEAM && contextId) {
      const u = await this.prisma.teamUser.findUnique({
        where: { userProfileId },
        select: { role: { select: { priority: true } } },
      });
      return u?.role?.priority ?? 999;
    }
    return 999;
  }
}
