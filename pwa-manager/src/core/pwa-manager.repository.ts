import { Injectable } from "@nestjs/common";
import { PrismaService, Prisma, PwaStatus } from "../../../pwa-prisma/src";
import {
  CreateAppDto,
  UpdateAppDto,
  PaginationQueryDto,
  PwaAppStatus,
  PwaAppFiltersQueryDto,
} from "../../../pwa-shared/src";
import { UserPayload } from "../../../pwa-shared/src/types/auth/dto/user-payload.dto";
import { ScopeType } from "../../../pwa-shared/src/types/org/roles/enums/scope.enum";

const appInclude = {
  details: true,
  contents: true,
  tags: true,
  terms: true,
  comments: true,
  eventsProfile: true,
  campaign: { select: { id: true, name: true } },
  team: { select: { id: true, name: true } },
  creatorCampaign: {
    select: {
      id: true,
      userProfileId: true,
      profile: { select: { username: true } },
    },
  },
  creatorTeam: {
    select: {
      id: true,
      userProfileId: true,
      profile: { select: { username: true } },
    },
  },
  domains: true,
  selectedCloak: {
    include: {
      segments: {
        include: { branches: true },
      },
    },
  },
} satisfies Prisma.PwaAppInclude;

export type PwaAppWithRelations = Prisma.PwaAppGetPayload<{
  include: typeof appInclude;
}>;

@Injectable()
export class PwaManagerRepository {
  constructor(private readonly prisma: PrismaService) {}

  async createApp(data: CreateAppDto, scope: ScopeType) {
    const eventsConfig = this.mapEventsToProfile(data.events);

    let campaignId: string;
    let campaignUserId: string | null = null;
    let teamUserId: string | null = null;
    let teamId: string | null = null;

    if (scope === ScopeType.TEAM) {
      const teamUser = await this.prisma.teamUser.findUnique({
        where: { userProfileId: data.ownerId },
        include: { team: { select: { campaignId: true } } },
      });
      if (!teamUser) {
        throw new Error("User is not linked to any team");
      }
      campaignId = teamUser.team.campaignId;
      teamId = teamUser.teamId;
      teamUserId = teamUser.id;
    } else {
      const campaignUser = await this.prisma.campaignUser.findUnique({
        where: { userProfileId: data.ownerId },
        select: { campaignId: true, id: true },
      });
      if (!campaignUser) {
        throw new Error("User is not linked to any campaign");
      }
      campaignId = campaignUser.campaignId;
      campaignUserId = campaignUser.id;
    }

    return this.prisma.$transaction(async (tx) => {
      const pwaApp = await tx.pwaApp.create({
        data: {
          name: data.name,
          status: data.status || PwaAppStatus.PUBLISHED,
          mainLocale: data.lang,
          domainId: data.domainId,
          destinationUrl: data.destinationUrl,
          productUrl: data.productUrl,
          author: data.author,
          rating: data.rating,

          adsText: data.adsText,
          category: data.category,
          categorySubtitle: data.categorySubtitle,

          installCount: data.installCount,
          installCountLabel: data.installCountLabel,

          reviewsCount: data.reviewsCount,
          reviewsCountLabel: data.reviewsCountLabel,

          appSize: data.appSize,
          appSizeLabel: data.appSizeLabel,

          ageLimit: data.ageLimit,
          ageLimitLabel: data.ageLimitLabel,

          iconUrl: data.iconUrl,
          galleryUrls: data.galleryUrls || [],

          ownerId: data.ownerId,
          campaignId: campaignId,
          cloakId: data.cloakId || null,
          ...(teamId ? { teamId } : {}),

          ...(campaignUserId
            ? { createdByCampaignUserId: campaignUserId }
            : {}),
          ...(teamUserId ? { createdByTeamUserId: teamUserId } : {}),

          geos: data.geos || [],

          details: { create: { publicName: data.name } },
          contents: {
            create: {
              locale: data.lang,
              title: data.name,
              description: data.description,
            },
          },
          tags: { create: data.tags.map((t) => ({ text: t.text })) },
          terms: { create: data.terms.map((t) => ({ text: t.text })) },
          comments: {
            create: data.comments.map((c) => ({
              author: c.author,
              text: c.text,
            })),
          },
          eventsProfile: { create: eventsConfig },
        },
        include: appInclude,
      });

      await tx.domain.update({
        where: { id: data.domainId },
        data: {
          status: "inactive",
          ownerId: data.ownerId,
          pwaAppId: pwaApp.id,
        },
      });

      return tx.pwaApp.findUniqueOrThrow({
        where: { id: pwaApp.id },
        include: appInclude,
      });
    });
  }

  async findOne(id: string) {
    return this.prisma.pwaApp.findUnique({
      where: { id },
      include: appInclude,
    });
  }

  async findAll(
    pagination: PaginationQueryDto,
    filters?: PwaAppFiltersQueryDto,
    user?: UserPayload,
  ) {
    const { limit = 10, offset = 0 } = pagination;

    const where: Prisma.PwaAppWhereInput = {
      isDeleted: false,
    };

    if (user) {
      if (user.scope === ScopeType.CAMPAIGN && user.contextId) {
        where.campaignId = user.contextId;
      } else if (user.scope === ScopeType.TEAM && user.contextId) {
        const team = await this.prisma.team.findUnique({
          where: { id: user.contextId },
          select: {
            campaignId: true,
            teamLead: { select: { userProfileId: true } },
          },
        });

        const isTeamLead = team?.teamLead?.userProfileId === user.id;

        if (isTeamLead) {
          where.OR = [
            { teamId: user.contextId },
            ...(team ? [{ campaignId: team.campaignId, teamId: null }] : []),
          ];
        } else {
          where.OR = [
            { teamId: user.contextId, ownerId: user.id },
            ...(team
              ? [
                  {
                    campaignId: team.campaignId,
                    teamId: null,
                    ownerId: user.id,
                  },
                ]
              : []),
          ];
        }
      }
    }

    if (filters?.status) {
      where.status = filters.status as PwaAppStatus.PUBLISHED;
    }

    if (filters?.campaignId) {
      where.campaignId = filters.campaignId;
    }

    if (filters?.ownerName) {
      where.OR = [
        ...(where.OR || []),
        {
          creatorCampaign: {
            profile: {
              username: { contains: filters.ownerName, mode: "insensitive" },
            },
          },
        },
        {
          creatorTeam: {
            profile: {
              username: { contains: filters.ownerName, mode: "insensitive" },
            },
          },
        },
      ];
    }

    if (filters?.campaignName) {
      where.campaign = {
        name: { contains: filters.campaignName, mode: "insensitive" },
      };
    }

    if (filters?.teamName) {
      where.team = {
        name: { contains: filters.teamName, mode: "insensitive" },
      };
    }

    if (filters?.ownerId) {
      where.OR = [
        ...(where.OR || []),
        { creatorCampaign: { userProfileId: filters.ownerId } },
        { creatorTeam: { userProfileId: filters.ownerId } },
      ];
    }

    const [items, total] = await this.prisma.$transaction([
      this.prisma.pwaApp.findMany({
        where,
        take: Number(limit),
        skip: Number(offset),
        orderBy: { createdAt: "desc" },
        include: appInclude,
      }),
      this.prisma.pwaApp.count({ where }),
    ]);
    return { items, total };
  }

  async update(id: string, data: UpdateAppDto) {
    return this.prisma.$transaction(async (tx) => {
      await tx.pwaApp.update({
        where: { id },
        data: {
          name: data.name,
          status: data.status ? (data.status as any) : PwaAppStatus.PUBLISHED,
          mainLocale: data.lang,
          destinationUrl: data.destinationUrl,
          productUrl: data.productUrl,
          author: data.author,
          rating: data.rating,

          adsText: data.adsText,
          category: data.category,
          categorySubtitle: data.categorySubtitle,

          installCount: data.installCount,
          installCountLabel: data.installCountLabel,

                    details: { create: { publicName: data.name } },
                    contents: {
                        create: {
                            locale: data.lang,
                            title: data.name,
                            description: data.description
                        }
                    },
                    tags: { create: data.tags.map(t => ({ text: t.text })) },
                    terms: { create: data.terms.map(t => ({ text: t.text })) },
                    comments: { create: data.comments.map(c => ({ author: c.author, text: c.text, rating: c.rating, date: c.date })) },
                    eventsProfile: { create: eventsConfig }
                },
                include: appInclude
            });

          appSize: data.appSize,
          appSizeLabel: data.appSizeLabel,

          ageLimit: data.ageLimit,
          ageLimitLabel: data.ageLimitLabel,

          iconUrl: data.iconUrl,
          galleryUrls: data.galleryUrls,
          cloakId: data.cloakId || null,
          geos: data.geos,

          details: { update: { publicName: data.name } },
        },
      });

      if (data.description || data.name) {
        await tx.pwaContent.updateMany({
          where: { pwaAppId: id, locale: data.lang },
          data: { description: data.description, title: data.name },
        });
      }

      if (data.tags) {
        await tx.pwaTag.deleteMany({ where: { pwaAppId: id } });
        await tx.pwaTag.createMany({
          data: data.tags.map((t) => ({ pwaAppId: id, text: t.text })),
        });
<<<<<<< Updated upstream
    }

    async findAll(pagination: PaginationQueryDto, filters?: PwaAppFiltersQueryDto, user?: UserPayload) {
        const { limit = 10, offset = 0 } = pagination;

        const where: Prisma.PwaAppWhereInput = {
            isDeleted: false,
        };

        if (user) {
            if (user.scope === ScopeType.CAMPAIGN && user.contextId) {
                where.campaignId = user.contextId;
            } else if (user.scope === ScopeType.TEAM && user.contextId) {
                const team = await this.prisma.team.findUnique({
                    where: { id: user.contextId },
                    select: {
                        campaignId: true,
                        teamLead: { select: { userProfileId: true } }
                    }
                });

                const isTeamLead = team?.teamLead?.userProfileId === user.id;

                if (isTeamLead) {
                    where.OR = [
                        { teamId: user.contextId },
                        ...(team ? [{ campaignId: team.campaignId, teamId: null }] : []),
                    ];
                } else {
                    where.OR = [
                        { teamId: user.contextId, ownerId: user.id },
                        ...(team ? [{ campaignId: team.campaignId, teamId: null, ownerId: user.id }] : []),
                    ];
                }
            }
        }

        if (filters?.status) {
            where.status = filters.status as PwaAppStatus.PUBLISHED;
        }

        if (filters?.campaignId) {
            where.campaignId = filters.campaignId;
        }

        if (filters?.ownerName) {
            where.OR = [
                ...(where.OR || []),
                { creatorCampaign: { profile: { username: { contains: filters.ownerName, mode: 'insensitive' } } } },
                { creatorTeam: { profile: { username: { contains: filters.ownerName, mode: 'insensitive' } } } }
            ];
        }

        if (filters?.campaignName) {
            where.campaign = { name: { contains: filters.campaignName, mode: 'insensitive' } };
        }

        if (filters?.teamName) {
            where.team = { name: { contains: filters.teamName, mode: 'insensitive' } };
        }

        if (filters?.ownerId) {
            where.OR = [
                ...(where.OR || []),
                { creatorCampaign: { userProfileId: filters.ownerId } },
                { creatorTeam: { userProfileId: filters.ownerId } }
            ];
        }

        const [items, total] = await this.prisma.$transaction([
            this.prisma.pwaApp.findMany({
                where,
                take: Number(limit),
                skip: Number(offset),
                orderBy: { createdAt: 'desc' },
                include: appInclude
            }),
            this.prisma.pwaApp.count({ where })
        ]);
        return { items, total };
    }

    async update(id: string, data: UpdateAppDto) {
        return this.prisma.$transaction(async (tx) => {
            await tx.pwaApp.update({
                where: { id },
                data: {
                    name: data.name,
                    status: data.status ? (data.status as any) : PwaAppStatus.PUBLISHED,
                    mainLocale: data.lang,
                    destinationUrl: data.destinationUrl,
                    productUrl: data.productUrl,
                    author: data.author,
                    rating: data.rating,

                    adsText: data.adsText,
                    category: data.category,
                    categorySubtitle: data.categorySubtitle,

                    installCount: data.installCount,
                    installCountLabel: data.installCountLabel,

                    reviewsCount: data.reviewsCount,
                    reviewsCountLabel: data.reviewsCountLabel,

                    appSize: data.appSize,
                    appSizeLabel: data.appSizeLabel,

                    ageLimit: data.ageLimit,
                    ageLimitLabel: data.ageLimitLabel,

                    iconUrl: data.iconUrl,
                    galleryUrls: data.galleryUrls,
                    cloakId: data.cloakId || null,
                    geos: data.geos,

                    details: { update: { publicName: data.name } }
                }
            });

            if (data.description || data.name) {
                await tx.pwaContent.updateMany({
                    where: { pwaAppId: id, locale: data.lang },
                    data: { description: data.description, title: data.name }
                });
            }

            if (data.tags) {
                await tx.pwaTag.deleteMany({ where: { pwaAppId: id } });
                await tx.pwaTag.createMany({ data: data.tags.map(t => ({ pwaAppId: id, text: t.text })) });
            }
            if (data.terms) {
                await tx.pwaTerm.deleteMany({ where: { pwaAppId: id } });
                await tx.pwaTerm.createMany({ data: data.terms.map(t => ({ pwaAppId: id, text: t.text })) });
            }
            if (data.comments) {
                await tx.pwaComment.deleteMany({ where: { pwaAppId: id } });
                await tx.pwaComment.createMany({ data: data.comments.map(c => ({ pwaAppId: id, author: c.author, text: c.text, rating: c.rating, date: c.date })) });
            }

            if (data.events) {
                const eventsConfig = this.mapEventsToProfile(data.events);
                await tx.pwaEventsProfile.upsert({
                    where: { pwaAppId: id },
                    create: { ...eventsConfig, pwaAppId: id },
                    update: eventsConfig
                });
            }

            return tx.pwaApp.findUniqueOrThrow({
                where: { id },
                include: appInclude
            });
        });
    }
  

  async delete(id: string) {
    return this.prisma.$transaction(async (tx) => {
      await tx.pwaDetails.deleteMany({ where: { pwaAppId: id } });
      await tx.pwaContent.deleteMany({ where: { pwaAppId: id } });
      await tx.pwaEventsConfig.deleteMany({ where: { pwaAppId: id } });
      await tx.pwaVersion.deleteMany({ where: { pwaAppId: id } });

      await tx.domain.updateMany({
        where: { pwaAppId: id },
        data: { pwaAppId: null, ownerId: null },
      });

      await tx.pwaSession.updateMany({
        where: { pwaAppId: id },
        data: { pwaAppId: null },
      });

      await tx.eventLog.updateMany({
        where: { pwaAppId: id },
        data: { pwaAppId: null },
      });

      await tx.cloak.updateMany({
        where: { pwaAppId: id },
        data: { pwaAppId: null },
      });

      return tx.pwaApp.delete({ where: { id } });
    });
  }

  async updateStatus(id: string, status: PwaAppStatus) {
    return this.prisma.pwaApp.update({
      where: { id },
      data: { status: status as unknown as PwaStatus },
    });
  }

  async setDomainActive(domainId: string) {
    return this.prisma.domain.update({
      where: { id: domainId },
      data: {
        status: "active",
        ownerId: null,
        pwaAppId: null,
      },
    });
  }

  private mapEventsToProfile(events: string[] = []) {
    return {
      viewContent: events.includes("viewContent"),
      firstOpen: events.includes("firstOpen"),
      reg: events.includes("reg"),
      sub: events.includes("sub"),
      dep: events.includes("dep"),
      redep: events.includes("redep"),
    };
  }
}
