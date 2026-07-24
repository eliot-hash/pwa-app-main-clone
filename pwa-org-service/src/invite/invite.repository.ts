import { Injectable } from "@nestjs/common";
import { RpcException } from "@nestjs/microservices";
import { status } from "@grpc/grpc-js";
import { Prisma, PrismaService } from "../../../pwa-prisma/src";
import { ScopeType } from "../../../pwa-shared/src";
import { ConsumeInviteResultDto } from "../../../pwa-shared/src";

const INVITE_INCLUDE = {
  role: { select: { id: true, name: true } },
  team: { select: { id: true, name: true } },
} satisfies Prisma.InviteInclude;

@Injectable()
export class InviteRepository {
  constructor(private readonly prisma: PrismaService) {}

  async create(data: Prisma.InviteUncheckedCreateInput) {
    return this.prisma.invite.create({ data, include: INVITE_INCLUDE });
  }

  async findAllByOrganization(orgId: string) {
    return this.prisma.invite.findMany({
      where: { orgId },
      include: INVITE_INCLUDE,
      orderBy: { createdAt: "desc" },
    });
  }

  async findById(id: string) {
    return this.prisma.invite.findUnique({
      where: { id },
      include: INVITE_INCLUDE,
    });
  }

  async findByToken(token: string) {
    return this.prisma.invite.findUnique({
      where: { token },
      include: INVITE_INCLUDE,
    });
  }

  async findTeam(teamId: string) {
    return this.prisma.team.findUnique({
      where: { id: teamId },
      select: { id: true, orgId: true },
    });
  }

  async findRole(roleId: number) {
    return this.prisma.role.findUnique({
      where: { id: roleId },
      select: { id: true, orgId: true },
    });
  }

  async findOrganizationUser(userId: string, orgId: string) {
    return this.prisma.organizationUser.findFirst({
      where: { userProfileId: userId, orgId },
    });
  }

  async findTeamUser(userId: string) {
    return this.prisma.teamUser.findUnique({
      where: { userProfileId: userId },
      select: { teamId: true },
    });
  }

  /** Actor's organization role priority (lower = more privilege). */
  async getOrganizationRolePriority(
    userId: string,
    orgId: string,
  ): Promise<number> {
    const cu = await this.prisma.organizationUser.findFirst({
      where: { userProfileId: userId, orgId },
      select: { role: { select: { priority: true } } },
    });
    return cu?.role?.priority ?? 999;
  }

  /**
   * Revoke is idempotent-guarded: only flips an active invite.
   * Returns the updated invite, or null if it was already revoked / not found
   * within the organization.
   */
  async revoke(id: string, orgId: string) {
    const result = await this.prisma.invite.updateMany({
      where: { id, orgId, revoked: false },
      data: { revoked: true },
    });
    if (result.count === 0) return null;
    return this.findById(id);
  }

  /**
   * Atomic consume + membership creation in a single transaction.
   *
   * The increment is a single guarded UPDATE ... WHERE used_count < max_uses
   * RETURNING — no read-then-write, so two concurrent consumes cannot both
   * succeed on a maxUses=1 invite. $queryRaw is required because $executeRaw
   * discards RETURNING and only yields the affected-row count.
   */
  async consumeAtomic(
    inviteId: string,
    userId: string,
  ): Promise<ConsumeInviteResultDto> {
    return this.prisma.$transaction(async (tx) => {
      const rows = await tx.$queryRaw<
        Array<{ orgId: string; teamId: string; roleId: number }>
      >`
        UPDATE "invites"
        SET "used_count" = "used_count" + 1, "updated_at" = now()
        WHERE id = ${inviteId} AND revoked = false AND "used_count" < "max_uses"
        RETURNING org_id AS "orgId", team_id AS "teamId", role_id AS "roleId"
      `;

      if (rows.length === 0) {
        throw new RpcException({
          code: status.INVALID_ARGUMENT,
          message: "Invite inactive or exhausted",
        });
      }

      const { orgId, teamId, roleId } = rows[0];

      await tx.organizationUser.deleteMany({ where: { userProfileId: userId } });

      await tx.teamUser.upsert({
        where: { userProfileId: userId },
        create: { userProfileId: userId, teamId, roleId },
        update: { teamId, roleId },
      });

      await tx.userProfile.update({
        where: { id: userId },
        data: { scope: ScopeType.TEAM },
      });

      return { teamId, orgId, roleId };
    });
  }
}
