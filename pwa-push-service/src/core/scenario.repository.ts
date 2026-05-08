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
