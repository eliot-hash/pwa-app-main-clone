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
      select: { id: true, campaignId: true },
    });
  }

  create(
    dto: CreateSplitDto,
    ctx: { campaignId: string; ownerId?: string; teamId?: string | null },
  ) {
    return this.prisma.pwaSplit.create({
      data: {
        name: dto.name ?? null,
        domainId: dto.domainId,
        campaignId: ctx.campaignId,
        ownerId: ctx.ownerId ?? null,
        teamId: ctx.teamId ?? null,
        items: {
          create: dto.variants.map((v) => ({
            pwaAppId: v.pwaId,
            weight: v.weight,
          })),
        },
      },
      include: splitInclude,
    });
  }

  findAll(where: { campaignId?: string; ownerId?: string }) {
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
