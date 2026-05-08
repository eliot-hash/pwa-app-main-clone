import { Injectable } from '@nestjs/common';
import { PrismaClient } from '@prisma/client';
import {
  CreateScenarioSetDto,
  UpdateScenarioSetDto,
  CreateScenarioSlotDto,
  UpdateScenarioSlotDto,
  CreateScenarioRuleDto,
  UpdateScenarioRuleDto,
  PushScenarioScopeType,
} from '../../../pwa-shared/src';

@Injectable()
export class ScenarioRepository {
  private prisma = new PrismaClient();

  async getAllSets() {
    return this.prisma.pushScenarioSet.findMany({
      include: {
        slots: {
          include: { rules: true },
          orderBy: [{ dayOfWeek: 'asc' }, { timeLocal: 'asc' }],
        },
      },
      orderBy: { priority: 'desc' },
    });
  }

  async getSetById(id: string) {
    return this.prisma.pushScenarioSet.findUnique({
      where: { id },
      include: {
        slots: {
          include: { rules: true },
          orderBy: [{ dayOfWeek: 'asc' }, { timeLocal: 'asc' }],
        },
      },
    });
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
      include: { slots: { include: { rules: true } } },
    });
  }

  async deleteSet(id: string) {
    return this.prisma.pushScenarioSet.delete({ where: { id } });
  }

  async createSlot(setId: string, dto: CreateScenarioSlotDto) {
    return this.prisma.pushScenarioSlot.create({
      data: {
        scenarioSetId: setId,
        dayOfWeek: dto.dayOfWeek,
        timeLocal: dto.timeLocal,
        isActive: dto.isActive ?? true,
        rules: dto.rules
          ? {
              create: dto.rules.map((r) => ({
                conditionType: r.conditionType,
                titleTemplate: r.titleTemplate,
                bodyTemplate: r.bodyTemplate,
                baseLanguage: r.baseLanguage ?? 'en',
                isActive: r.isActive ?? true,
              })),
            }
          : undefined,
      },
      include: { rules: true },
    });
  }

  async updateSlot(slotId: string, dto: UpdateScenarioSlotDto) {
    return this.prisma.pushScenarioSlot.update({
      where: { id: slotId },
      data: dto,
      include: { rules: true },
    });
  }

  async deleteSlot(slotId: string) {
    return this.prisma.pushScenarioSlot.delete({ where: { id: slotId } });
  }

  async createItem(setId: string, dto: {
    dayOfWeek: number;
    timeLocal: string;
    isActive?: boolean;
    conditionType: string;
    titleTemplate: string;
    bodyTemplate: string;
    baseLanguage?: string;
  }) {
    return this.prisma.pushScenarioSlot.create({
      data: {
        scenarioSetId: setId,
        dayOfWeek: dto.dayOfWeek,
        timeLocal: dto.timeLocal,
        isActive: dto.isActive ?? true,
        rules: {
          create: {
            conditionType: dto.conditionType as any,
            titleTemplate: dto.titleTemplate,
            bodyTemplate: dto.bodyTemplate,
            baseLanguage: dto.baseLanguage ?? 'en',
            isActive: true,
          },
        },
      },
      include: { rules: true },
    });
  }

  async updateItem(slotId: string, dto: {
    timeLocal?: string;
    isActive?: boolean;
    conditionType?: string;
    titleTemplate?: string;
    bodyTemplate?: string;
    baseLanguage?: string;
  }) {
    const slot = await this.prisma.pushScenarioSlot.findUnique({
      where: { id: slotId },
      include: { rules: true },
    });
    if (!slot) throw new Error(`Slot ${slotId} not found`);

    const ruleId = slot.rules[0]?.id;

    const [updatedSlot] = await this.prisma.$transaction([
      this.prisma.pushScenarioSlot.update({
        where: { id: slotId },
        data: {
          ...(dto.timeLocal !== undefined && { timeLocal: dto.timeLocal }),
          ...(dto.isActive !== undefined && { isActive: dto.isActive }),
        },
        include: { rules: true },
      }),
      ...(ruleId
        ? [this.prisma.pushScenarioRule.update({
            where: { id: ruleId },
            data: {
              ...(dto.conditionType && { conditionType: dto.conditionType as any }),
              ...(dto.titleTemplate && { titleTemplate: dto.titleTemplate }),
              ...(dto.bodyTemplate && { bodyTemplate: dto.bodyTemplate }),
              ...(dto.baseLanguage && { baseLanguage: dto.baseLanguage }),
            },
          })]
        : []),
    ]);

    return updatedSlot;
  }

  async copyDayToAll(setId: string, fromDay: number) {
    const slots = await this.prisma.pushScenarioSlot.findMany({
      where: { scenarioSetId: setId, dayOfWeek: fromDay },
      include: { rules: true },
    });

    const targetDays = [0, 1, 2, 3, 4, 5, 6].filter((d) => d !== fromDay);

    const ruleIds: string[] = [];

    await this.prisma.$transaction(async (tx) => {
      // Delete existing slots for target days
      await tx.pushScenarioSlot.deleteMany({
        where: { scenarioSetId: setId, dayOfWeek: { in: targetDays } },
      });

      // Recreate for each target day
      for (const day of targetDays) {
        for (const slot of slots) {
          const created = await tx.pushScenarioSlot.create({
            data: {
              scenarioSetId: setId,
              dayOfWeek: day,
              timeLocal: slot.timeLocal,
              isActive: slot.isActive,
              rules: {
                create: slot.rules.map((r) => ({
                  conditionType: r.conditionType,
                  titleTemplate: r.titleTemplate,
                  bodyTemplate: r.bodyTemplate,
                  baseLanguage: r.baseLanguage,
                  isActive: r.isActive,
                })),
              },
            },
            include: { rules: true },
          });
          ruleIds.push(...created.rules.map((r) => r.id));
        }
      }
    });

    return { ruleIds };
  }

  async upsertRule(slotId: string, dto: CreateScenarioRuleDto) {
    return this.prisma.pushScenarioRule.upsert({
      where: { slotId_conditionType: { slotId, conditionType: dto.conditionType } },
      create: {
        slotId,
        conditionType: dto.conditionType,
        titleTemplate: dto.titleTemplate,
        bodyTemplate: dto.bodyTemplate,
        baseLanguage: dto.baseLanguage ?? 'en',
        isActive: dto.isActive ?? true,
      },
      update: {
        titleTemplate: dto.titleTemplate,
        bodyTemplate: dto.bodyTemplate,
        baseLanguage: dto.baseLanguage ?? 'en',
        isActive: dto.isActive ?? true,
      },
    });
  }

  async updateRule(ruleId: string, dto: UpdateScenarioRuleDto) {
    return this.prisma.pushScenarioRule.update({
      where: { id: ruleId },
      data: dto,
    });
  }

  async deleteRule(ruleId: string) {
    return this.prisma.pushScenarioRule.delete({ where: { id: ruleId } });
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
}
