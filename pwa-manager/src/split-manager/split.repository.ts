import { Injectable } from "@nestjs/common";
import { PrismaService } from "../../../pwa-prisma/src";
import { CreateSplitDto, UpdateSplitDto } from "../../../pwa-shared/src";

const splitInclude = {
  domain: { select: { id: true, hostname: true } },
  items: {
    include: { pwaApp: { select: { id: true, name: true, isDeleted: true } } },
  },
} as const;

@Injectable()
export class SplitRepository {
  constructor(private readonly prisma: PrismaService) {}

  findDomain(domainId: string) {
    return this.prisma.domain.findUnique({
      where: { id: domainId },
      include: { pwaSplit: true },
    });
  }

  findApps(ids: string[]) {
    return this.prisma.pwaApp.findMany({
      where: { id: { in: ids }, isDeleted: false },
      select: { id: true, orgId: true },
    });
  }

  // domain_id is hard-@unique while deletes are soft, so a deleted split keeps
  // holding its domain forever. Creating on such a domain must therefore REVIVE
  // the dead row (full overwrite: meta + items) instead of inserting — a plain
  // create would die on the unique constraint. An ACTIVE split on the domain is
  // rejected earlier by assertDomainFree.
  create(
    dto: CreateSplitDto,
    ctx: { orgId: string; ownerId?: string; teamId?: string | null },
  ) {
    const data = {
      name: dto.name ?? null,
      orgId: ctx.orgId,
      ownerId: ctx.ownerId ?? null,
      teamId: ctx.teamId ?? null,
      isDeleted: false,
      items: {
        create: dto.variants.map((v) => ({
          pwaAppId: v.pwaId,
          weight: v.weight,
        })),
      },
    };

    return this.prisma.$transaction(async (tx) => {
      const existing = await tx.pwaSplit.findUnique({
        where: { domainId: dto.domainId },
        select: { id: true },
      });
      if (existing) {
        await tx.pwaSplitItem.deleteMany({ where: { splitId: existing.id } });
        return tx.pwaSplit.update({
          where: { id: existing.id },
          data,
          include: splitInclude,
        });
      }
      return tx.pwaSplit.create({
        data: { ...data, domainId: dto.domainId },
        include: splitInclude,
      });
    });
  }

  findAll(where: { orgId?: string; ownerId?: string }) {
    return this.prisma.pwaSplit.findMany({
      where: { isDeleted: false, ...where },
      include: splitInclude,
      orderBy: { createdAt: "desc" },
    });
  }

  findOne(id: string) {
    return this.prisma.pwaSplit.findFirst({
      where: { id, isDeleted: false },
      include: splitInclude,
    });
  }

  async update(id: string, dto: UpdateSplitDto) {
    return this.prisma.$transaction(async (tx) => {
      // Moving the split onto a domain whose previous split was soft-deleted:
      // the dead row still owns domain_id (hard @unique), so clear it out of
      // the way. An ACTIVE occupant is rejected earlier by assertDomainFree.
      if (dto.domainId) {
        const occupying = await tx.pwaSplit.findUnique({
          where: { domainId: dto.domainId },
          select: { id: true, isDeleted: true },
        });
        if (occupying && occupying.id !== id && occupying.isDeleted) {
          await tx.pwaSplitItem.deleteMany({
            where: { splitId: occupying.id },
          });
          await tx.pwaSplit.delete({ where: { id: occupying.id } });
        }
      }
      if (dto.variants?.length) {
        // Full replace of the membership set.
        await tx.pwaSplitItem.deleteMany({ where: { splitId: id } });
        await tx.pwaSplitItem.createMany({
          data: dto.variants.map((v) => ({
            splitId: id,
            pwaAppId: v.pwaId,
            weight: v.weight,
          })),
        });
      }
      return tx.pwaSplit.update({
        where: { id },
        data: {
          ...(dto.name !== undefined && { name: dto.name }),
          ...(dto.domainId && { domainId: dto.domainId }),
        },
        include: splitInclude,
      });
    });
  }

  softDelete(id: string) {
    return this.prisma.pwaSplit.update({
      where: { id },
      data: { isDeleted: true },
    });
  }
}
