import { Injectable } from "@nestjs/common";
import { PrismaClient } from "@prisma/client";
import { CreatePushSplitDto, UpdatePushSplitDto } from "../../../pwa-shared/src";

const splitInclude = {
  pwaApp: { select: { id: true, name: true, orgId: true } },
  items: {
    include: { scenarioSet: { select: { id: true, name: true, isActive: true } } },
  },
} as const;

@Injectable()
export class PushSplitRepository {
  private prisma = new PrismaClient();

  findPwa(pwaAppId: string) {
    return this.prisma.pwaApp.findUnique({
      where: { id: pwaAppId },
      select: { id: true, orgId: true, pushSplit: true },
    });
  }

  findScenarioSets(ids: string[]) {
    return this.prisma.pushScenarioSet.findMany({
      where: { id: { in: ids } },
      select: { id: true, orgId: true },
    });
  }

  create(
    dto: CreatePushSplitDto,
    ctx: { orgId: string; ownerId?: string; teamId?: string | null },
  ) {
    return this.prisma.pushSplit.create({
      data: {
        name: dto.name ?? null,
        pwaAppId: dto.pwaAppId,
        orgId: ctx.orgId,
        ownerId: ctx.ownerId ?? null,
        teamId: ctx.teamId ?? null,
        items: {
          create: dto.variants.map((v) => ({
            scenarioSetId: v.scenarioSetId,
            weight: v.weight,
          })),
        },
      },
      include: splitInclude,
    });
  }

  findAll(where: { orgId?: string; ownerId?: string }) {
    return this.prisma.pushSplit.findMany({
      where: { isDeleted: false, ...where },
      include: splitInclude,
      orderBy: { createdAt: "desc" },
    });
  }

  findOne(id: string) {
    return this.prisma.pushSplit.findFirst({
      where: { id, isDeleted: false },
      include: splitInclude,
    });
  }

  async update(id: string, dto: UpdatePushSplitDto) {
    return this.prisma.$transaction(async (tx) => {
      if (dto.variants?.length) {
        // Full replace of the membership set.
        await tx.pushSplitItem.deleteMany({ where: { splitId: id } });
        await tx.pushSplitItem.createMany({
          data: dto.variants.map((v) => ({
            splitId: id,
            scenarioSetId: v.scenarioSetId,
            weight: v.weight,
          })),
        });
      }
      return tx.pushSplit.update({
        where: { id },
        data: {
          ...(dto.name !== undefined && { name: dto.name }),
          ...(dto.pwaAppId && { pwaAppId: dto.pwaAppId }),
        },
        include: splitInclude,
      });
    });
  }

  softDelete(id: string) {
    return this.prisma.pushSplit.update({
      where: { id },
      data: { isDeleted: true },
    });
  }
}
