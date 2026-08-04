import { Injectable } from "@nestjs/common";
import { PrismaService } from "@pwa/prisma";
import {
  CreateCloakConfigDto,
  UpdateCloakConfigDto,
  ScopeType,
} from "@pwa/shared";

@Injectable()
export class CloakConfigRepository {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Owning org/team read from the membership rows rather than taken from the
   * JWT claim: cloak_configs.org_id has an FK to organizations, so a token
   * carrying an org that no longer exists (stale token, reseeded env) would
   * otherwise fail the insert. SYSTEM users belong to no org — both stay null.
   */
  async resolveCreatorContext(
    userProfileId: string | null | undefined,
    scope: ScopeType | undefined,
  ): Promise<{ orgId: string | null; teamId: string | null }> {
    if (!userProfileId) return { orgId: null, teamId: null };

    if (scope === ScopeType.TEAM) {
      const teamUser = await this.prisma.teamUser.findUnique({
        where: { userProfileId },
        include: { team: { select: { orgId: true } } },
      });
      return teamUser
        ? { orgId: teamUser.team.orgId, teamId: teamUser.teamId }
        : { orgId: null, teamId: null };
    }

    const orgUser = await this.prisma.organizationUser.findUnique({
      where: { userProfileId },
      select: { orgId: true },
    });
    return { orgId: orgUser?.orgId ?? null, teamId: null };
  }

  create(
    dto: CreateCloakConfigDto,
    ctx: {
      orgId?: string | null;
      teamId?: string | null;
      ownerId?: string | null;
    },
  ) {
    return this.prisma.cloakConfig.create({
      data: {
        name: dto.name,
        allowedGeos: dto.allowedGeos,
        orgId: ctx.orgId ?? null,
        teamId: ctx.teamId ?? null,
        ownerId: ctx.ownerId ?? null,
      },
    });
  }

  findAll(where: { orgId?: string; ownerId?: string }) {
    return this.prisma.cloakConfig.findMany({
      where: { isDeleted: false, ...where },
      orderBy: { createdAt: "desc" },
    });
  }

  findOne(id: string) {
    return this.prisma.cloakConfig.findFirst({
      where: { id, isDeleted: false },
    });
  }

  update(id: string, dto: UpdateCloakConfigDto) {
    return this.prisma.cloakConfig.update({
      where: { id },
      data: {
        ...(dto.name !== undefined && { name: dto.name }),
        ...(dto.allowedGeos?.length ? { allowedGeos: dto.allowedGeos } : {}),
      },
    });
  }

  softDelete(id: string) {
    return this.prisma.cloakConfig.update({
      where: { id },
      data: { isDeleted: true },
    });
  }
}
