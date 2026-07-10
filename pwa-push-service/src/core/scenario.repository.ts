import { Injectable } from "@nestjs/common";
import { PrismaClient, Prisma } from "@prisma/client";
import {
  CreateScenarioSetDto,
  UpdateScenarioSetDto,
  UpsertScenarioDto,
  CreateScenarioSlotDto,
  CreateScenarioTriggerDto,
  PushTranslationDto,
} from "../../../pwa-shared/src";

const SET_INCLUDE = {
  slots: {
    include: {
      rules: {
        include: { translations: true },
        orderBy: { timeLocal: "asc" as const },
      },
    },
    orderBy: { dayOfWeek: "asc" as const },
  },
  triggers: {
    include: { translations: true },
    orderBy: { delayMinutes: "asc" as const },
  },
} satisfies Prisma.PushScenarioSetInclude;

@Injectable()
export class ScenarioRepository {
  private prisma = new PrismaClient();

  /** Lists scenario sets; scoped to a campaign when campaignId is given. */
  async getAllSets(campaignId?: string) {
    const sets = await this.prisma.pushScenarioSet.findMany({
      where: campaignId ? { campaignId } : undefined,
      include: SET_INCLUDE,
      orderBy: { createdAt: "desc" },
    });
    return sets.map((s) => this.mapDates(s));
  }

  /**
   * Per-scenario delivery-funnel counts from push_send_logs. COUNT(col) counts
   * non-null timestamps, so each metric = number of send logs that reached that
   * funnel stage (sent → delivered → clicked, plus unsubscribed). `attempts`
   * counts logs whose web-push call was actually made (delivery_status left the
   * initial 'queued' state, i.e. sent + failed). Scoped to a campaign when
   * campaignId is given; otherwise spans all scenarios (SYSTEM).
   */
  async getScenarioStats(campaignId?: string) {
    const rows = await this.prisma.$queryRaw<
      Array<{
        scenarioId: string;
        attempts: bigint;
        sent: bigint;
        delivered: bigint;
        clicked: bigint;
        unsubscribed: bigint;
      }>
    >(Prisma.sql`
      SELECT
        l.scenario_set_id        AS "scenarioId",
        COUNT(*) FILTER (WHERE l.delivery_status <> 'queued') AS attempts,
        COUNT(l.sent_at)         AS sent,
        COUNT(l.delivered_at)    AS delivered,
        COUNT(l.click_at)        AS clicked,
        COUNT(l.unsubscribed_at) AS unsubscribed
      FROM push_send_logs l
      ${
        campaignId
          ? Prisma.sql`JOIN push_scenario_sets s ON s.id = l.scenario_set_id AND s.campaign_id = ${campaignId}`
          : Prisma.empty
      }
      WHERE l.scenario_set_id IS NOT NULL
      GROUP BY l.scenario_set_id
    `);

    return rows.map((r) => ({
      scenarioId: r.scenarioId,
      attempts: Number(r.attempts),
      sent: Number(r.sent),
      delivered: Number(r.delivered),
      clicked: Number(r.clicked),
      unsubscribed: Number(r.unsubscribed),
    }));
  }

  async getSetById(id: string) {
    const set = await this.prisma.pushScenarioSet.findUnique({
      where: { id },
      include: SET_INCLUDE,
    });
    if (!set) throw new Error(`Scenario with ID ${id} not found`);
    return this.mapDates(set);
  }

  async createSet(
    dto: CreateScenarioSetDto,
    createdBy: string,
    campaignId: string | null,
  ) {
    const set = await this.prisma.pushScenarioSet.create({
      data: {
        name: dto.name,
        scheduleType: (dto.scheduleType ?? "daily") as any,
        isActive: dto.isActive ?? true,
        campaignId: campaignId ?? null,
        createdBy,
        slots: this.buildSlots(dto.slots),
        triggers: this.buildTriggers(dto.triggers),
      },
      include: SET_INCLUDE,
    });
    return this.mapDates(set);
  }

  async updateSet(id: string, dto: UpdateScenarioSetDto, updatedBy: string) {
    const set = await this.prisma.pushScenarioSet.update({
      where: { id },
      data: {
        ...(dto.name !== undefined ? { name: dto.name } : {}),
        ...(dto.scheduleType !== undefined
          ? { scheduleType: dto.scheduleType as any }
          : {}),
        ...(dto.isActive !== undefined ? { isActive: dto.isActive } : {}),
        updatedBy,
      },
      include: SET_INCLUDE,
    });
    return this.mapDates(set);
  }

  async deleteSet(id: string) {
    return this.prisma.pushScenarioSet.delete({ where: { id } });
  }

  /** Full replace: metadata + all slots/rules/translations + all triggers/translations. */
  async upsertFullScenario(
    id: string,
    dto: UpsertScenarioDto,
    updatedBy: string,
  ) {
    return this.prisma.$transaction(async (tx) => {
      await tx.pushScenarioSet.update({
        where: { id },
        data: {
          ...(dto.name !== undefined ? { name: dto.name } : {}),
          ...(dto.scheduleType !== undefined
            ? { scheduleType: dto.scheduleType as any }
            : {}),
          ...(dto.isActive !== undefined ? { isActive: dto.isActive } : {}),
          updatedBy,
        },
      });

      // Cascades remove rules + translations.
      await tx.pushScenarioSlot.deleteMany({ where: { scenarioSetId: id } });
      await tx.pushScenarioTrigger.deleteMany({ where: { scenarioSetId: id } });

      for (const slot of dto.slots ?? []) {
        await tx.pushScenarioSlot.create({
          data: { scenarioSetId: id, ...this.slotData(slot) },
        });
      }
      for (const trigger of dto.triggers ?? []) {
        await tx.pushScenarioTrigger.create({
          data: { scenarioSetId: id, ...this.triggerData(trigger) },
        });
      }

      const full = await tx.pushScenarioSet.findUnique({
        where: { id },
        include: SET_INCLUDE,
      });
      return this.mapDates(full!);
    });
  }

  /** The active scenario set bound to a PWA, filtered to one schedule type. */
  async getPwaScenarioSet(pwaAppId: string, scheduleType: "daily" | "event") {
    const app = await this.prisma.pwaApp.findUnique({
      where: { id: pwaAppId },
      select: {
        pushConfig: {
          include: {
            slots: {
              where: { isActive: true },
              include: {
                rules: {
                  where: { isActive: true },
                  include: { translations: true },
                },
              },
            },
            triggers: {
              where: { isActive: true },
              include: { translations: true },
            },
          },
        },
      },
    });
    const set = app?.pushConfig;
    if (!set || !set.isActive || set.scheduleType !== scheduleType) return null;
    return set;
  }

  async createSendLog(data: {
    subscriberId: string;
    pwaAppId: string;
    scheduledForUtc: Date;
    scenarioSetId?: string;
    slotId?: string;
    ruleId?: string;
    triggerId?: string;
    geo?: string;
    language?: string;
    conditionType?: string;
  }) {
    return this.prisma.pushSendLog.create({ data: data as any });
  }

  async updateSendLog(id: string, data: any) {
    return this.prisma.pushSendLog.updateMany({ where: { id }, data });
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
        deliveryStatus: { in: ["queued", "sent"] },
      },
    });
  }

  // ── builders ────────────────────────────────────────────────────────────────

  private buildSlots(slots?: CreateScenarioSlotDto[]) {
    if (!slots?.length) return undefined;
    return { create: slots.map((s) => this.slotData(s)) };
  }

  private slotData(slot: CreateScenarioSlotDto) {
    return {
      dayOfWeek: Number(slot.dayOfWeek),
      isActive: slot.isActive ?? true,
      rules: {
        create: (slot.rules ?? []).map((r) => ({
          conditionType: r.conditionType as any,
          timeLocal: r.timeLocal,
          isActive: r.isActive ?? true,
          translations: { create: this.translationData(r.translations) },
        })),
      },
    };
  }

  private buildTriggers(triggers?: CreateScenarioTriggerDto[]) {
    if (!triggers?.length) return undefined;
    return { create: triggers.map((t) => this.triggerData(t)) };
  }

  private triggerData(trigger: CreateScenarioTriggerDto) {
    return {
      conditionType: trigger.conditionType as any,
      delayMinutes: Number(trigger.delayMinutes),
      isActive: trigger.isActive ?? true,
      translations: { create: this.translationData(trigger.translations) },
    };
  }

  /** Guarantees exactly one default translation (first, if none flagged). */
  private translationData(translations: PushTranslationDto[]) {
    const list = translations ?? [];
    const hasDefault = list.some((t) => t.isDefault);
    return list.map((t, i) => ({
      language: t.language.toLowerCase(),
      titleTemplate: t.titleTemplate,
      bodyTemplate: t.bodyTemplate,
      isDefault: hasDefault ? !!t.isDefault : i === 0,
    }));
  }

  private mapDates(data: any) {
    return {
      ...data,
      createdAt: data.createdAt?.toISOString(),
      updatedAt: data.updatedAt?.toISOString(),
    };
  }
}
