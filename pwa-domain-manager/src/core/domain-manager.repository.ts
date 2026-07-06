import { Injectable } from "@nestjs/common";
import { PrismaService, Prisma, Domain } from "../../../pwa-prisma/src";

@Injectable()
export class DomainManagerRepository {
  constructor(private readonly prisma: PrismaService) {}

  async create(
    data: Prisma.DomainUncheckedCreateInput,
  ): Promise<Domain> {
    return this.prisma.domain.create({ data });
  }

  async findAll(params: {
    where: Prisma.DomainWhereInput;
    skip: number;
    take: number;
  }) {
    const { where, skip, take } = params;

    const [items, total] = await Promise.all([
      this.prisma.domain.findMany({
        where,
        take,
        skip,
        orderBy: { createdAt: "desc" },
        include: {
          pwaApp: {
            select: { id: true, name: true },
          },
        },
      }),
      this.prisma.domain.count({ where }),
    ]);
    return { items, total };
  }

  async findOne(id: string): Promise<Domain | null> {
    return this.prisma.domain.findUnique({
      where: { id },
      include: { pwaApp: true },
    });
  }

  async findOneScoped(
    id: string,
    scopeFilter: Prisma.DomainWhereInput,
  ): Promise<Domain | null> {
    return this.prisma.domain.findFirst({
      where: { id, AND: [scopeFilter] },
      include: { pwaApp: true },
    });
  }

  async findCampaignMemberIds(campaignId: string): Promise<string[]> {
    const members = await this.prisma.campaignUser.findMany({
      where: { campaignId },
      select: { userProfileId: true },
    });
    return members.map((m) => m.userProfileId);
  }

  async findTeamMemberIds(teamId: string): Promise<string[]> {
    const members = await this.prisma.teamUser.findMany({
      where: { teamId },
      select: { userProfileId: true },
    });
    return members.map((m) => m.userProfileId);
  }

  async update(id: string, data: Prisma.DomainUpdateInput): Promise<Domain> {
    return this.prisma.domain.update({
      where: { id },
      data,
    });
  }

  async findOneByHostname(hostname: string): Promise<Domain | null> {
    return this.prisma.domain.findUnique({
      where: { hostname },
      include: { pwaApp: true },
    });
  }

  async remove(id: string): Promise<Domain> {
    return this.prisma.domain.delete({
      where: { id },
    });
  }

  async findAllCheckable(): Promise<(Domain & { pwaApp: { id: string } | null })[]> {
    return this.prisma.domain.findMany({
      where: {
        status: { not: 'expired' as any },
      },
      select: {
        id: true,
        hostname: true,
        status: true,
        pwaAppId: true,
        ownerId: true,
        createdAt: true,
        updatedAt: true,
        pwaApp: { select: { id: true } },
      },
    }) as any;
  }

  /**
   * Domains flagged for auto-renewal whose expiry falls before the given date
   * and that have not already expired/errored. Used by the auto-renew worker.
   */
  async findAutoRenewable(before: Date): Promise<Domain[]> {
    return this.prisma.domain.findMany({
      where: {
        autoRenew: true,
        expiresAt: { not: null, lte: before },
        status: { notIn: ["expired", "error"] as any },
      },
    });
  }

  async reactivatePwaApp(pwaAppId: string): Promise<void> {
    await this.prisma.pwaApp.update({
      where: { id: pwaAppId },
      data: { status: "active" as any },
    });
  }

  async markDomainExpired(domainId: string, pwaAppId: string | null): Promise<void> {
    await this.prisma.domain.update({
      where: { id: domainId },
      data: { status: 'expired' as any },
    });

    if (pwaAppId) {
      await this.prisma.pwaApp.update({
        where: { id: pwaAppId },
        data: { status: 'expired' as any },
      });
    }
  }
}
