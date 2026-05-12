import { Injectable } from '@nestjs/common';
import { PrismaClient } from '@prisma/client';
import {
  CreateScenarioSetDto,
  UpdateScenarioSetDto,
  UpsertScenarioDto,
  GetPushAnalyticsDto,
  PushScenarioScopeType,
} from '../../../pwa-shared/src';

@Injectable()
export class ScenarioRepository {
  private prisma = new PrismaClient();

  async getAllSets() {
    const sets = await this.prisma.pushScenarioSet.findMany({
      include: {
        slots: {
          include: {
            rules: {
              orderBy: { timeLocal: 'asc' },
            },
          },
          orderBy: { dayOfWeek: 'asc' },
        },
      },
      orderBy: { priority: 'desc' },
    });
    return sets.map(s => this.mapDates(s));
  }

  async getSetById(id: string) {
    const set = await this.prisma.pushScenarioSet.findUnique({
      where: { id },
      include: {
        slots: {
          include: {
            rules: {
              orderBy: { timeLocal: 'asc' },
            },
          },
          orderBy: { dayOfWeek: 'asc' },
        },
      },
    });
    return set ? this.mapDates(set) : null;
  }

  async createSet(dto: CreateScenarioSetDto, createdBy: string) {
    const priority = this.scopePriority(dto.scopeType);
    return this.prisma.pushScenarioSet.create({
      data: {
        name: dto.name,
        scopeType: dto.scopeType,
        scopeValue: dto.scopeValue ?? null,
        priority,
        isActive: dto.isActive ?? true,
        createdBy,
      },
      include: { slots: { include: { rules: true } } },
    });
  }

  async updateSet(id: string, dto: UpdateScenarioSetDto, updatedBy: string) {
    const data: any = { ...dto, updatedBy };
    if (dto.scopeType) data.priority = this.scopePriority(dto.scopeType);
    return this.prisma.pushScenarioSet.update({
      where: { id },
      data,
      include: {
        slots: {
          include: {
            rules: {
              orderBy: { timeLocal: 'asc' },
            },
          },
          orderBy: { dayOfWeek: 'asc' },
        },
      },
    });
  }

  async deleteSet(id: string) {
    return this.prisma.pushScenarioSet.delete({ where: { id } });
  }

  async upsertFullScenario(
    id: string,
    dto: UpsertScenarioDto,
    updatedBy: string,
  ): Promise<{ scenario: any; newRuleIds: string[] }> {
    const newRuleIds: string[] = [];

    const scenario = await this.prisma.$transaction(async (tx) => {
      // 1. Update scenario metadata
      const data: any = { updatedBy };
      if (dto.name !== undefined) data.name = dto.name;
      if (dto.scopeType !== undefined) {
        data.scopeType = dto.scopeType;
        data.priority = this.scopePriority(dto.scopeType);
      }
      if (dto.scopeValue !== undefined) data.scopeValue = dto.scopeValue;
      if (dto.isActive !== undefined) data.isActive = dto.isActive;

      await tx.pushScenarioSet.update({ where: { id }, data });

      // 2. Delete all existing slots (cascade removes rules too)
      await tx.pushScenarioSlot.deleteMany({ where: { scenarioSetId: id } });

      // 3. Recreate slots + rules
      for (const slot of dto.slots ?? []) {
        const created = await tx.pushScenarioSlot.create({
          data: {
            scenarioSetId: id,
            dayOfWeek: slot.dayOfWeek,
            isActive: slot.isActive ?? true,
            rules: {
              create: (slot.rules ?? []).map((r) => ({
                conditionType: r.conditionType as any,
                timeLocal: r.timeLocal,
                titleTemplate: r.titleTemplate,
                bodyTemplate: r.bodyTemplate,
                baseLanguage: r.baseLanguage ?? 'en',
                isActive: r.isActive ?? true,
              })),
            },
          },
          include: { rules: true },
        });
        newRuleIds.push(...created.rules.map((r) => r.id));
      }

      // 4. Return full updated scenario
      const full = await tx.pushScenarioSet.findUnique({
        where: { id },
        include: {
          slots: {
            include: {
              rules: {
                orderBy: { timeLocal: 'asc' },
              },
            },
            orderBy: { dayOfWeek: 'asc' },
          },
        },
      });
      return this.mapDates(full!);
    });

    return { scenario, newRuleIds };
  }

  private mapDates(data: any) {
    return {
      ...data,
      createdAt: data.createdAt?.toISOString(),
      updatedAt: data.updatedAt?.toISOString(),
    };
  }

  async getActiveSetsForScheduler() {
    return this.prisma.pushScenarioSet.findMany({
      where: { isActive: true },
      include: {
        slots: {
          where: { isActive: true },
          include: {
            rules: { where: { isActive: true } },
          },
        },
      },
      orderBy: { priority: 'desc' },
    });
  }

  async getTranslation(ruleId: string, lang: string) {
    return this.prisma.pushTranslationCache.findUnique({
      where: { ruleId_languageCode: { ruleId, languageCode: lang } },
    });
  }

  async upsertTranslation(ruleId: string, lang: string, title: string, body: string) {
    return this.prisma.pushTranslationCache.upsert({
      where: { ruleId_languageCode: { ruleId, languageCode: lang } },
      create: { ruleId, languageCode: lang, translatedTitle: title, translatedBody: body, status: 'done' },
      update: { translatedTitle: title, translatedBody: body, status: 'done' },
    });
  }

  async createSendLog(data: {
    subscriberId: string;
    scenarioSetId: string;
    slotId: string;
    ruleId: string;
    pwaAppId: string;
    geo?: string;
    language?: string;
    conditionType: string;
    scheduledForUtc: Date;
  }) {
    return this.prisma.pushSendLog.create({ data: data as any });
  }

  async updateSendLog(id: string, data: any) {
    return this.prisma.pushSendLog.update({ where: { id }, data });
  }

  async getDailyLogCount(subscriberId: string, date: Date) {
    const dayStart = new Date(date);
    dayStart.setUTCHours(0, 0, 0, 0);
    const dayEnd = new Date(date);
    dayEnd.setUTCHours(23, 59, 59, 999);

    return this.prisma.pushSendLog.count({
      where: {
        subscriberId,
        scheduledForUtc: { gte: dayStart, lte: dayEnd },
        deliveryStatus: { in: ['queued', 'sent'] },
      },
    });
  }

  private scopePriority(scope: PushScenarioScopeType): number {
    if (scope === 'pwa') return 30;
    if (scope === 'geo') return 20;
    return 10;
  }

  async getAnalytics(dto: GetPushAnalyticsDto) {
    const where: any = {};
    if (dto.pwaAppId) where.pwaAppId = dto.pwaAppId;
    if (dto.geo) where.geo = dto.geo;
    if (dto.startDate || dto.endDate) {
      where.scheduledForUtc = {};
      if (dto.startDate) where.scheduledForUtc.gte = new Date(dto.startDate);
      if (dto.endDate) where.scheduledForUtc.lte = new Date(dto.endDate);
    }

    const [totalSent, totalOpened, totalClicked, totalConverted] = await Promise.all([
      this.prisma.pushSendLog.count({ where: { ...where, sentAt: { not: null } } }),
      this.prisma.pushSendLog.count({ where: { ...where, openAt: { not: null } } }),
      this.prisma.pushSendLog.count({ where: { ...where, clickAt: { not: null } } }),
      this.prisma.pushSendLog.count({ where: { ...where, conversionAt: { not: null } } }),
    ]);

    const ctr = totalSent > 0 ? (totalClicked / totalSent) * 100 : 0;
    const openRate = totalSent > 0 ? (totalOpened / totalSent) * 100 : 0;

    return {
      totalSent,
      totalOpened,
      totalClicked,
      totalConverted,
      ctr: parseFloat(ctr.toFixed(2)),
      openRate: parseFloat(openRate.toFixed(2)),
    };
  }
}
