import { Injectable } from "@nestjs/common";
import {
  PrismaService,
  Prisma,
  PwaStatus,
  WorkingObjectType,
} from "../../../pwa-prisma/src";
import {
  CreateAppDto,
  UpdateAppDto,
  PaginationQueryDto,
  PwaAppStatus,
  PwaAppFiltersQueryDto,
} from "../../../pwa-shared/src";
import { UserPayload } from "../../../pwa-shared/src/types/auth/dto/user-payload.dto";
import { ScopeType } from "../../../pwa-shared/src/types/org/roles/enums/scope.enum";
import {
  SharableEntityRepository,
  CrudRules,
} from "../../../pwa-shared/src/common/abstracts/sharable-entity.repository";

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
  workingObjectLink: { select: { workingObjectId: true } },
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
export class PwaManagerRepository extends SharableEntityRepository {
  constructor(private readonly prisma: PrismaService) {
    super();
  }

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
          status: (data.status || PwaAppStatus.BUILDING) as any,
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

          vapidPublicKey: (data as any).vapidPublicKey || null,
          vapidPrivateKey: (data as any).vapidPrivateKey || null,
          vapidSubject: (data as any).vapidSubject || null,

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
              rating: c.rating,
              date: c.date,
            })),
          },
          eventsProfile: { create: eventsConfig },
        },
        include: appInclude,
      });

      const workingObject = await tx.workingObject.create({
        data: { type: WorkingObjectType.PWA },
      });

      await tx.workingObjectPwa.create({
        data: { workingObjectId: workingObject.id, pwaAppId: pwaApp.id },
      });

      const crudRules = await tx.crudAccessRules.create({
        data: { read: true, update: true, delete: true, create: true },
      });
      const accessProfile = await tx.accessProfile.create({
        data: { name: `share-${crudRules.id}`, crudRulesId: crudRules.id },
      });
      await tx.shareUserProfile.create({
        data: {
          workingObjectId: workingObject.id,
          userProfileId: data.ownerId,
          accessProfileId: accessProfile.id,
          createdBy: data.ownerId,
        },
      });

      // Write the Kafka intent atomically with the pwaApp record.
      // The OutboxPollerWorker will pick this up and publish to Kafka.
      // If this transaction rolls back, the event is never written → no orphaned DB record.
      await (tx as any).outboxEvent.create({
        data: {
          topic: 'domain.bind.requested',
          payload: { pwaId: pwaApp.id, domainId: data.domainId },
        },
      });

      return tx.pwaApp.findUniqueOrThrow({
        where: { id: pwaApp.id },
        include: appInclude,
      });
    });
  }

  async findUnprocessedOutboxEvents(limit = 50): Promise<{ id: string; topic: string; payload: any }[]> {
    return (this.prisma as any).outboxEvent.findMany({
      where: { processedAt: null },
      orderBy: { createdAt: 'asc' },
      take: limit,
    });
  }

  async markOutboxEventProcessed(id: string): Promise<void> {
    await (this.prisma as any).outboxEvent.update({
      where: { id },
      data: { processedAt: new Date() },
    });
  }

  async findOne(id: string) {
    return this.prisma.pwaApp.findUnique({
      where: { id },
      include: appInclude,
    });
  }

  async findManyByIds(ids: string[]) {
    return this.prisma.pwaApp.findMany({
      where: { id: { in: ids } },
      select: { id: true, status: true },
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
          const sharedPwaIds = await this.getSharedPwaIds(
            user.id,
            user.contextId,
            team?.campaignId ?? null,
          );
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
            ...(sharedPwaIds.length ? [{ id: { in: sharedPwaIds } }] : []),
          ];
        }
      }
    }

    const scopeOrConditions = where.OR ? [...where.OR] : undefined;
    if (scopeOrConditions) delete where.OR;

    if (filters?.status) {
      where.status = filters.status as PwaAppStatus.PUBLISHED;
    }

    if (filters?.campaignId && (!user || user.scope === ScopeType.SYSTEM)) {
      where.campaignId = filters.campaignId;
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

    const filterAndConditions: Prisma.PwaAppWhereInput[] = [];

    if (filters?.ownerName) {
      filterAndConditions.push({
        OR: [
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
        ],
      });
    }

    if (filters?.ownerId) {
      filterAndConditions.push({
        OR: [
          { creatorCampaign: { userProfileId: filters.ownerId } },
          { creatorTeam: { userProfileId: filters.ownerId } },
        ],
      });
    }

    if (scopeOrConditions || filterAndConditions.length) {
      where.AND = [
        ...(scopeOrConditions ? [{ OR: scopeOrConditions }] : []),
        ...filterAndConditions,
      ];
    }

    if (filters?.name) {
      where.name = { contains: filters.name, mode: 'insensitive' };
    }

    if (filters?.domain) {
      where.domains = {
        some: { hostname: { contains: filters.domain, mode: 'insensitive' } },
      };
    }

    if (filters?.search) {
      where.OR = [
        ...(where.OR || []),
        { name: { contains: filters.search, mode: 'insensitive' } },
        { domains: { some: { hostname: { contains: filters.search, mode: 'insensitive' } } } },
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

  async getCrudRulesMap(
    userId: string,
    scope: ScopeType,
    contextId: string | undefined,
    workingObjectIds: string[],
  ): Promise<Map<string, CrudRules>> {
    const full: CrudRules = {
      read: true,
      update: true,
      delete: true,
      create: true,
    };

    if (scope === ScopeType.SYSTEM || scope === ScopeType.CAMPAIGN) {
      return new Map(workingObjectIds.map((id) => [id, full]));
    }

    const teamUser = await this.prisma.teamUser.findFirst({
      where: { userProfileId: userId, teamId: contextId },
      select: { roleId: true },
    });

    const now = new Date();

    const [roleShares, personalShares] = await Promise.all([
      teamUser?.roleId
        ? this.prisma.shareRole.findMany({
            where: {
              roleId: teamUser.roleId,
              workingObjectId: { in: workingObjectIds },
              OR: [{ expiresAt: null }, { expiresAt: { gt: now } }],
            },
            include: { accessProfile: { include: { crudRules: true } } },
          })
        : Promise.resolve([]),
      this.prisma.shareUserProfile.findMany({
        where: {
          userProfileId: userId,
          workingObjectId: { in: workingObjectIds },
          OR: [{ expiresAt: null }, { expiresAt: { gt: now } }],
        },
        include: { accessProfile: { include: { crudRules: true } } },
      }),
    ]);

    const result = new Map<string, CrudRules>();

    for (const share of roleShares) {
      const r = share.accessProfile.crudRules;
      if (r)
        result.set(share.workingObjectId, {
          read: r.read,
          update: r.update,
          delete: r.delete,
          create: r.create,
        });
    }

    for (const share of personalShares) {
      const r = share.accessProfile.crudRules;
      if (r)
        result.set(share.workingObjectId, {
          read: r.read,
          update: r.update,
          delete: r.delete,
          create: r.create,
        });
    }

    return result;
  }

  async update(id: string, data: UpdateAppDto) {
    return this.prisma.$transaction(async (tx) => {
      const defined = <T>(v: T | undefined): v is T => v !== undefined;

      await tx.pwaApp.update({
        where: { id },
        data: {
          ...(defined(data.name) && { name: data.name }),
          ...(defined(data.status)
            ? { status: data.status as any }
            : { status: PwaAppStatus.PUBLISHED }),
          ...(defined(data.lang) && { mainLocale: data.lang }),
          ...(defined(data.destinationUrl) && {
            destinationUrl: data.destinationUrl,
          }),
          ...(defined(data.productUrl) && { productUrl: data.productUrl }),
          ...(defined(data.author) && { author: data.author }),
          ...(defined(data.rating) && { rating: data.rating }),
          ...(defined(data.adsText) && { adsText: data.adsText }),
          ...(defined(data.category) && { category: data.category }),
          ...(defined(data.categorySubtitle) && {
            categorySubtitle: data.categorySubtitle,
          }),
          ...(defined(data.installCount) && {
            installCount: data.installCount,
          }),
          ...(defined(data.installCountLabel) && {
            installCountLabel: data.installCountLabel,
          }),
          ...(defined(data.reviewsCount) && {
            reviewsCount: data.reviewsCount,
          }),
          ...(defined(data.reviewsCountLabel) && {
            reviewsCountLabel: data.reviewsCountLabel,
          }),
          ...(defined(data.appSize) && { appSize: data.appSize }),
          ...(defined(data.appSizeLabel) && {
            appSizeLabel: data.appSizeLabel,
          }),
          ...(defined(data.ageLimit) && { ageLimit: data.ageLimit }),
          ...(defined(data.ageLimitLabel) && {
            ageLimitLabel: data.ageLimitLabel,
          }),
          ...(defined(data.iconUrl) && { iconUrl: data.iconUrl }),
          ...(defined(data.galleryUrls) && { galleryUrls: data.galleryUrls }),
          ...(defined(data.geos) && { geos: data.geos }),
          ...(data.cloakId !== undefined && { cloakId: data.cloakId || null }),
          ...(data.domainId && { domainId: data.domainId }),

          ...(defined(data.name) && {
            details: { update: { publicName: data.name } },
          }),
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
      }
      if (data.terms) {
        await tx.pwaTerm.deleteMany({ where: { pwaAppId: id } });
        await tx.pwaTerm.createMany({
          data: data.terms.map((t) => ({ pwaAppId: id, text: t.text })),
        });
      }
      if (data.comments) {
        await tx.pwaComment.deleteMany({ where: { pwaAppId: id } });
        await tx.pwaComment.createMany({
          data: data.comments.map((c) => ({
            pwaAppId: id,
            author: c.author,
            text: c.text,
            rating: c.rating,
            date: c.date,
          })),
        });
      }

      if (data.events) {
        const eventsConfig = this.mapEventsToProfile(data.events);
        await tx.pwaEventsProfile.upsert({
          where: { pwaAppId: id },
          create: { ...eventsConfig, pwaAppId: id },
          update: eventsConfig,
        });
      }

      return tx.pwaApp.findUniqueOrThrow({
        where: { id },
        include: appInclude,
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
        data: { pwaAppId: null, ownerId: null, status: "active" as any },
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

      const workingObjectLink = await tx.workingObjectPwa.findUnique({
        where: { pwaAppId: id },
        select: { workingObjectId: true },
      });

      if (workingObjectLink) {
        const { workingObjectId } = workingObjectLink;

        const userShares = await tx.shareUserProfile.findMany({
          where: { workingObjectId },
          select: { id: true, accessProfileId: true },
        });
        for (const share of userShares) {
          await tx.shareUserProfile.delete({ where: { id: share.id } });
          const profile = await tx.accessProfile.delete({
            where: { id: share.accessProfileId },
            select: { crudRulesId: true },
          });
          if (profile.crudRulesId) {
            await tx.crudAccessRules.delete({
              where: { id: profile.crudRulesId },
            });
          }
        }

        const roleShares = await tx.shareRole.findMany({
          where: { workingObjectId },
          select: { id: true, accessProfileId: true },
        });
        for (const share of roleShares) {
          await tx.shareRole.delete({ where: { id: share.id } });
          const profile = await tx.accessProfile.delete({
            where: { id: share.accessProfileId },
            select: { crudRulesId: true },
          });
          if (profile.crudRulesId) {
            await tx.crudAccessRules.delete({
              where: { id: profile.crudRulesId },
            });
          }
        }

        await tx.workingObject.delete({ where: { id: workingObjectId } });
      }

      return tx.pwaApp.delete({ where: { id } });
    });
  }

  async isBuilding(id: string): Promise<boolean> {
    const app = await this.prisma.pwaApp.findUnique({
      where: { id },
      select: { status: true },
    });
    return app?.status === 'building';
  }

  async updateStatus(id: string, status: PwaAppStatus) {
    try {
      return await this.prisma.pwaApp.update({
        where: { id },
        data: { status: status as unknown as PwaStatus },
      });
    } catch (err: any) {
      if (
        err instanceof Prisma.PrismaClientKnownRequestError &&
        err.code === "P2025"
      ) {
        return null;
      }
      throw err;
    }
  }

  async deleteSafe(id: string) {
    try {
      return await this.delete(id);
    } catch (err: any) {
      if (
        err instanceof Prisma.PrismaClientKnownRequestError &&
        err.code === "P2025"
      ) {
        return null;
      }
      throw err;
    }
  }

  async findDomainById(domainId: string) {
    return this.prisma.domain.findUnique({ where: { id: domainId } });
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

  private async getSharedPwaIds(
    userId: string,
    teamId: string,
    campaignId: string | null,
  ): Promise<string[]> {
    const teamUser = await this.prisma.teamUser.findFirst({
      where: { userProfileId: userId, teamId },
      select: { roleId: true },
    });

    const now = new Date();
    const notExpired = {
      OR: [{ expiresAt: null }, { expiresAt: { gt: now } }],
    };

    const [personalShares, roleShares] = await Promise.all([
      this.prisma.shareUserProfile.findMany({
        where: { userProfileId: userId, ...notExpired },
        select: { workingObjectId: true },
      }),
      teamUser?.roleId
        ? this.prisma.shareRole.findMany({
            where: { roleId: teamUser.roleId, ...notExpired },
            select: { workingObjectId: true },
          })
        : Promise.resolve([]),
    ]);

    const workingObjectIds = [
      ...personalShares.map((s) => s.workingObjectId),
      ...roleShares.map((s) => s.workingObjectId),
    ];

    if (!workingObjectIds.length) return [];

    // Scope to current campaign to prevent stale shares from previous contexts leaking in
    const pwaWhere: Prisma.WorkingObjectPwaWhereInput = {
      workingObjectId: { in: workingObjectIds },
    };
    if (campaignId) pwaWhere.pwaApp = { campaignId };

    const links = await this.prisma.workingObjectPwa.findMany({
      where: pwaWhere,
      select: { pwaAppId: true },
    });

    return links.map((l) => l.pwaAppId);
  }
}
