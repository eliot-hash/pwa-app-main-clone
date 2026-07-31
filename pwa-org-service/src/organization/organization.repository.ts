import { Injectable } from "@nestjs/common";
import {
  BONUS_TEMPLATE_ORGANIZATION_NAME,
  CreateOrganizationDto,
  PaginationQueryDto,
  UpdateOrganizationDto,
} from "../../../pwa-shared/src";
import { PrismaService } from "../../../pwa-prisma/src";
import { OrganizationFiltersQueryDto } from "../../../pwa-shared/src/types/org/organization/dto/filters-query.dto";
import { Prisma } from "../../../pwa-prisma/src";

@Injectable()
export class OrganizationRepository {
  constructor(private readonly prisma: PrismaService) {}

  async create(data: CreateOrganizationDto) {
    return this.prisma.organization.create({
      data: {
        name: data.name,
        owner: {
          connect: {
            id: data.ownerId,
          },
        },
      },
    });
  }

  async findOne(id: string) {
    return this.prisma.organization.findUnique({
      where: { id },
    });
  }

  async findAll(
    pagination?: PaginationQueryDto,
    filters?: OrganizationFiltersQueryDto,
  ) {
    const where: Prisma.OrganizationWhereInput = {
      AND: [{ name: { not: BONUS_TEMPLATE_ORGANIZATION_NAME } }],
      ...(filters
        ? {
            ...(filters.ownerUsername
              ? {
                  owner: {
                    username: {
                      contains: filters.ownerUsername,
                    mode: "insensitive",
                  },
                },
                }
              : {}),
            ...(filters.search
              ? {
                  name: { contains: filters.search, mode: "insensitive" },
                }
              : {}),
          }
        : {}),
    };

    const [items, total] = await Promise.all([
      this.prisma.organization.findMany({
        where,
        take: pagination?.limit || 10,
        skip: pagination?.offset || 0,
        orderBy: { createdAt: "desc" },
        include: {
          owner: true,
        },
      }),
      this.prisma.organization.count({ where }),
    ]);

    return { items, total };
  }

  async update(data: UpdateOrganizationDto) {
    const id = data.id;
    delete data.id;
    return this.prisma.organization.update({
      where: { id: id },
      data,
    });
  }

  async delete(id: string) {
    return this.prisma.$transaction(async (tx) => {
      await tx.team.deleteMany({
        where: { orgId: id },
      });

      await tx.organizationUser.deleteMany({
        where: { orgId: id },
      });

      await tx.role.deleteMany({
        where: { orgId: id },
      });

      return tx.organization.delete({
        where: { id },
      });
    });
  }

  async upsertMember(userId: string, orgId: string, roleId: number) {
    return this.prisma.organizationUser.upsert({
      where: { userProfileId: userId },
      create: {
        userProfileId: userId,
        orgId: orgId,
        roleId: roleId,
      },
      update: { roleId },
      include: {
        role: true,
        profile: true,
      },
    });
  }
}
