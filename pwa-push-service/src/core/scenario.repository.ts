import { Injectable } from "@nestjs/common";
import { PrismaClient, Prisma } from "@prisma/client";
import {
  CreateScenarioSetDto,
  UpdateScenarioSetDto,
  UpsertScenarioDto,
  CreateScenarioSlotDto,
  CreateScenarioRuleDto,
  CreateScenarioTriggerDto,
  PushTranslationDto,
  PushVariantDto,
  scopeWhere,
  ResourceType,
  ResourceAccessLevel,
  SerializedScope,
} from "../../../pwa-shared/src";

// Variants in stable order (ORDER BY id) — pickWeighted's determinism depends
// on a stable walk order, same convention as push-split items.
const VARIANTS_INCLUDE = {
  variants: {
    include: { translations: true },
    orderBy: { id: "asc" as const },
  },
} as const;

const SET_INCLUDE = {
  slots: {
    include: {
      rules: {
        include: VARIANTS_INCLUDE,
        orderBy: { timeLocal: "asc" as const },
      },
    },
    orderBy: { dayOfWeek: "asc" as const },
  },
  triggers: {
    include: VARIANTS_INCLUDE,
    orderBy: { delayMinutes: "asc" as const },
  },
} satisfies Prisma.PushScenarioSetInclude;

@Injectable()
export class ScenarioRepository {
  private prisma = new PrismaClient();

  /**
   * Turns the gateway's serialized scope into a Prisma WHERE, reusing the shared
   * `scopeWhere` so push scoping stays identical to PWA/Tokens/Domains. Ownership
   * lives in `createdBy` (not `ownerId`), hence the field override. "System"/empty
   * → no restriction.
   */
  private scopeToWhere(
    scope?: SerializedScope,
  ): Prisma.PushScenarioSetWhereInput {
    if (!scope?.level || scope.level === "System") return {};
    return scopeWhere(
      {
        level: scope.level as ResourceAccessLevel,
        ownerId: scope.ownerId,
        teamId: scope.teamId,
        orgId: scope.orgId,
        resource: ResourceType.PUSHES,
      },
      { ownerField: "createdBy" },
    ) as Prisma.PushScenarioSetWhereInput;
  }

  /**
   * Same scope, expressed as a raw-SQL JOIN condition for the stats query (which
   * aggregates push_send_logs, not scenario sets). Kept in lockstep with
   * `scopeToWhere`. Returns Prisma.empty for "System"/empty (no JOIN filter).
   */
  private scopeToStatsJoin(scope?: SerializedScope): Prisma.Sql {
    if (!scope?.level || scope.level === "System") {
      // No JOIN — count every log (matches the original SYSTEM behavior,
      // including logs of since-deleted scenarios).
      return Prisma.empty;
    }
    switch (scope.level) {
      case ResourceAccessLevel.Own:
        return Prisma.sql`JOIN push_scenario_sets s ON s.id = l.scenario_set_id AND s.created_by = ${scope.ownerId}`;
      case ResourceAccessLevel.Team:
        return Prisma.sql`JOIN push_scenario_sets s ON s.id = l.scenario_set_id AND (s.team_id = ${scope.teamId} OR s.created_by = ${scope.ownerId})`;
      case ResourceAccessLevel.Organization:
        return Prisma.sql`JOIN push_scenario_sets s ON s.id = l.scenario_set_id AND s.org_id = ${scope.orgId}`;
      default:
        // None or unknown level: match nothing (fail closed).
        return Prisma.sql`JOIN push_scenario_sets s ON s.id = l.scenario_set_id AND FALSE`;
    }
  }

  /** Lists scenario sets the caller's access level allows. */
  async getAllSets(scope?: SerializedScope) {
    const sets = await this.prisma.pushScenarioSet.findMany({
      where: this.scopeToWhere(scope),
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
   * initial 'queued' state, i.e. sent + failed). Restricted to the scenarios the
   * caller's access level allows via the scope JOIN (System = all).
   */
  async getScenarioStats(scope?: SerializedScope) {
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
      ${this.scopeToStatsJoin(scope)}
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

  async getSetById(id: string, scope?: SerializedScope) {
    // findFirst (not findUnique) so the scope WHERE can be ANDed in — an out-of-
    // scope id reads as "not found" rather than leaking another organization's set.
    const set = await this.prisma.pushScenarioSet.findFirst({
      where: { AND: [{ id }, this.scopeToWhere(scope)] },
      include: SET_INCLUDE,
    });
    if (!set) throw new Error(`Scenario with ID ${id} not found`);
    return this.mapDates(set);
  }

  async createSet(
    dto: CreateScenarioSetDto,
    createdBy: string,
    orgId: string | null,
    teamId: string | null = null,
  ) {
    const set = await this.prisma.pushScenarioSet.create({
      data: {
        name: dto.name,
        scheduleEnabled: dto.scheduleEnabled ?? true,
        eventEnabled: dto.eventEnabled ?? false,
        isActive: dto.isActive ?? true,
        orgId: orgId ?? null,
        teamId: teamId ?? null,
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
        ...(dto.scheduleEnabled !== undefined
          ? { scheduleEnabled: dto.scheduleEnabled }
          : {}),
        ...(dto.eventEnabled !== undefined
          ? { eventEnabled: dto.eventEnabled }
          : {}),
        ...(dto.isActive !== undefined ? { isActive: dto.isActive } : {}),
        updatedBy,
      },
      include: SET_INCLUDE,
    });
    return this.mapDates(set);
  }

  async deleteSet(id: string, scope?: SerializedScope) {
    // deleteMany so the scope WHERE applies; count 0 = not yours / absent.
    const res = await this.prisma.pushScenarioSet.deleteMany({
      where: { AND: [{ id }, this.scopeToWhere(scope)] },
    });
    if (res.count === 0) throw new Error(`Scenario with ID ${id} not found`);
    return { success: true };
  }

  /** Full replace: metadata + all slots/rules/translations + all triggers/translations. */
  async upsertFullScenario(
    id: string,
    dto: UpsertScenarioDto,
    updatedBy: string,
    scope?: SerializedScope,
  ) {
    return this.prisma.$transaction(async (tx) => {
      // Ownership gate: the set must be within the caller's scope, else the
      // update reads as "not found" (closes cross-scope edit via id).
      const inScope = await tx.pushScenarioSet.findFirst({
        where: { AND: [{ id }, this.scopeToWhere(scope)] },
        select: { id: true },
      });
      if (!inScope) throw new Error(`Scenario with ID ${id} not found`);

      await tx.pushScenarioSet.update({
        where: { id },
        data: {
          ...(dto.name !== undefined ? { name: dto.name } : {}),
          ...(dto.scheduleEnabled !== undefined
            ? { scheduleEnabled: dto.scheduleEnabled }
            : {}),
          ...(dto.eventEnabled !== undefined
            ? { eventEnabled: dto.eventEnabled }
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

  /** The active scenario set bound to a PWA, gated by one delivery mode's flag. */
  async getPwaScenarioSet(pwaAppId: string, mode: "schedule" | "event") {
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
                  include: VARIANTS_INCLUDE,
                },
              },
            },
            triggers: {
              where: { isActive: true },
              include: VARIANTS_INCLUDE,
            },
          },
        },
      },
    });
    const set = app?.pushConfig;
    const modeDisabled =
      mode === "schedule" ? !set?.scheduleEnabled : !set?.eventEnabled;
    if (!set || !set.isActive || modeDisabled) return null;
    return set;
  }

  // Loads a specific scenario set by id (used when a subscriber was assigned a
  // set via the PWA's push split). Same shape/mode gating as getPwaScenarioSet.
  async getScenarioSetById(scenarioSetId: string, mode: "schedule" | "event") {
    const set = await this.prisma.pushScenarioSet.findUnique({
      where: { id: scenarioSetId },
      include: {
        slots: {
          where: { isActive: true },
          include: {
            rules: {
              where: { isActive: true },
              include: VARIANTS_INCLUDE,
            },
          },
        },
        triggers: {
          where: { isActive: true },
          include: VARIANTS_INCLUDE,
        },
      },
    });
    const modeDisabled =
      mode === "schedule" ? !set?.scheduleEnabled : !set?.eventEnabled;
    if (!set || !set.isActive || modeDisabled) return null;
    return set;
  }

  async createSendLog(data: {
    subscriberId: string;
    pwaAppId: string;
    scheduledForUtc: Date;
    scenarioSetId?: string;
    slotId?: string;
    ruleId?: string;
    ruleVariantId?: string;
    triggerId?: string;
    triggerVariantId?: string;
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
          variants: { create: this.variantData(r) },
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
      variants: { create: this.variantData(trigger) },
    };
  }

  /**
   * Branches of a rule/trigger. The panel always sends `variants` (one branch =
   * plain push, several = split push); the legacy `translations` shape is
   * accepted as a single weight-100 branch. A rule with neither is rejected —
   * it could never send anything.
   */
  private variantData(entity: {
    variants?: PushVariantDto[];
    translations?: PushTranslationDto[];
  }) {
    const variants = entity.variants?.length
      ? entity.variants
      : entity.translations?.length
        ? [{ weight: 100, translations: entity.translations }]
        : null;
    if (!variants) {
      throw new Error("Each rule/trigger needs at least one variant");
    }
    return variants.map((v) => ({
      weight: Math.max(1, Math.round(Number(v.weight) || 100)),
      translations: { create: this.translationData(v.translations) },
    }));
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
