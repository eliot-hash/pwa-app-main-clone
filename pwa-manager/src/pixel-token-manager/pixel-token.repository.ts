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
    const { pixelId, token, description, ownerId, campaignId, teamId } = data;
    // `id` is an internal uuid (auto-generated); the Facebook pixel id is the
    // editable `pixelId` field.
    return this.prisma.pixelToken.create({
      data: {
        pixelId: pixelId != null ? BigInt(pixelId) : null,
        token,
        description,
        ownerId,
        campaignId,
        teamId,
      },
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

  async findOneByPixelId(pixelId: string | number | bigint) {
    return this.prisma.pixelToken.findUnique({
      where: { pixelId: BigInt(pixelId) },
    });
  }

  async update(data: {
    id?: string;
    pixelId?: string | number | bigint | null;
    token?: string;
    description?: string | null;
  }) {
    const { id, ...fields } = data;
    // `id` is a stable internal uuid; `pixelId` and `token` are the editable
    // Facebook credentials.
    const payload: Prisma.PixelTokenUpdateInput = {};
    if (fields.token) payload.token = fields.token;
    if (fields.pixelId !== undefined) {
      payload.pixelId =
        fields.pixelId === null || fields.pixelId === ""
          ? null
          : BigInt(fields.pixelId);
    }
    if (fields.description !== undefined)
      payload.description = fields.description || null;
    return this.prisma.pixelToken.update({ where: { id }, data: payload });
  }

  async delete(id: string) {
    return this.prisma.$transaction(async (tx) => {
      const eventPixelCount = await tx.eventPixel.count({
        where: { pixelTokenId: id },
      });
      const sessionCount = await tx.pwaSession.count({ where: { pixelId: id } });

      // Preserve historical send records (event_pixels / legacy sessions):
      // deactivate and unlink from all PWAs instead of a hard delete.
      if (eventPixelCount > 0 || sessionCount > 0) {
        await tx.pwaPixel.deleteMany({ where: { pixelTokenId: id } });
        return tx.pixelToken.update({
          where: { id },
          data: { status: "inactive" },
        });
      }

      // No history → hard delete (PwaPixel links cascade).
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
