import { Injectable } from "@nestjs/common";
import { Prisma, PrismaService } from "../../../pwa-prisma/src";
import {
  CreatePixelTokenDto,
  PaginationQueryDto,
  PixelTokenFiltersQueryDto,
  ResourceType,
} from "../../../pwa-shared/src";
import { UserPayload } from "../../../pwa-shared/src/types/auth/dto/user-payload.dto";
import { buildScopeFilter } from "../../../pwa-shared/src/common/access/build-scope-filter";

@Injectable()
export class PixelTokenRepository {
  constructor(private readonly prisma: PrismaService) {}

  async create(data: CreatePixelTokenDto) {
    const { id, token, description, ownerId, campaignId, teamId } = data;
    return this.prisma.pixelToken.create({
      data: { id, token, description, ownerId, campaignId, teamId },
    });
  }

  async findAll(
    pagination: PaginationQueryDto,
    filters: PixelTokenFiltersQueryDto,
    user: UserPayload,
  ) {
    const { limit = 10, offset = 0 } = pagination;
    const take = Number(limit);
    const skip = Number(offset);

    const where: Prisma.PixelTokenWhereInput = {};
    const andConditions: Prisma.PixelTokenWhereInput[] = [];

    const scopeFilter = buildScopeFilter(
      user,
      ResourceType.TOKENS,
    ) as Prisma.PixelTokenWhereInput;
    if (Object.keys(scopeFilter).length) {
      andConditions.push(scopeFilter);
    }

    if (filters.ownerUsername) {
      where.owner = {
        username: { contains: filters.ownerUsername, mode: "insensitive" },
      };
    }

    if (filters.campaignName) {
      where.campaign = {
        name: { contains: filters.campaignName, mode: "insensitive" },
      };
    }

    if (filters.teamName) {
      where.team = {
        name: { contains: filters.teamName, mode: "insensitive" },
      };
    }

    if (filters.search) {
      andConditions.push({
        OR: [
          { token: { contains: filters.search, mode: "insensitive" } },
          { description: { contains: filters.search, mode: "insensitive" } },
          {
            owner: {
              username: { contains: filters.search, mode: "insensitive" },
            },
          },
        ],
      });
    }

    if (andConditions.length) {
      where.AND = andConditions;
    }

    const [items, total] = await this.prisma.$transaction([
      this.prisma.pixelToken.findMany({
        where,
        take,
        skip,
        orderBy: { createdAt: "desc" },
        include: {
          owner: { select: { username: true, email: true } },
          campaign: { select: { id: true, name: true } },
          team: { select: { id: true, name: true } },
        },
      }),
      this.prisma.pixelToken.count({ where }),
    ]);

    return { items, total };
  }

  async findOne(id: string) {
    return this.prisma.pixelToken.findUnique({ where: { id } });
  }

  async findOneByToken(token: string) {
    return this.prisma.pixelToken.findUnique({ where: { token } });
  }

  async update(data: { id?: string; token?: string; description?: string | null }) {
    const { id, ...fields } = data;
    const payload: Prisma.PixelTokenUpdateInput = {};
    if (fields.token) {
      payload.token = fields.token;
      payload.id = fields.token;
    }
    if (fields.description !== undefined) payload.description = fields.description || null;
    return this.prisma.pixelToken.update({ where: { id }, data: payload });
  }

  async delete(id: string) {
    return this.prisma.$transaction(async (tx) => {
      await tx.pwaApp.updateMany({
        where: { pixelTokenId: id },
        data: { pixelTokenId: null },
      });

      const sessionCount = await tx.pwaSession.count({ where: { pixelId: id } });
      const logCount = await tx.eventLog.count({ where: { pixelId: id } });

      if (sessionCount > 0 || logCount > 0) {
        return tx.pixelToken.update({
          where: { id },
          data: { status: 'inactive' },
        });
      }

      return tx.pixelToken.delete({ where: { id } });
    });
  }

  async findUserMembership(userId: string) {
    const campaignUser = await this.prisma.campaignUser.findFirst({
      where: { userProfileId: userId },
      select: { campaignId: true },
    });

    const teamUser = await this.prisma.teamUser.findFirst({
      where: { userProfileId: userId },
      select: { teamId: true, team: { select: { campaignId: true } } },
    });

    return {
      campaignId:
        campaignUser?.campaignId || teamUser?.team?.campaignId || null,
      teamId: teamUser?.teamId || null,
    };
  }
}
