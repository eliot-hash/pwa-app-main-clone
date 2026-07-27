import { Injectable } from "@nestjs/common";
import { PrismaService } from "@pwa/prisma";
import { CreateCloakConfigDto, UpdateCloakConfigDto } from "@pwa/shared";

@Injectable()
export class CloakConfigRepository {
  constructor(private readonly prisma: PrismaService) {}

  create(
    dto: CreateCloakConfigDto,
    ctx: { orgId?: string | null; ownerId?: string | null },
  ) {
    return this.prisma.cloakConfig.create({
      data: {
        name: dto.name,
        allowedGeos: dto.allowedGeos,
        orgId: ctx.orgId ?? null,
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
