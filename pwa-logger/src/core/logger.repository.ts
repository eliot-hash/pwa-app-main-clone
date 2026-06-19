import { Injectable, Logger } from "@nestjs/common";
import { Prisma } from "@prisma/client";
import { CreateEventLogPayload } from "../../../pwa-shared/src/types/kafka/payload/event-log.payload";
import { AuditLogPayload } from "../../../pwa-shared/src/types/kafka/payload/audit-log.payload";
import { PrismaService } from "pwa-prisma/src/prisma.service";

@Injectable()
export class LoggerRepository {
  private readonly logger = new Logger(LoggerRepository.name);

  constructor(private readonly prisma: PrismaService) {}

  async createAuditLog(input: AuditLogPayload): Promise<void> {
    try {
      const {
        userId,
        action,
        entityType,
        entityId,
        scope,
        contextId,
        status,
        ip,
        userAgent,
        requestId,
        errorMessage,
        metadata,
      } = input;

      await this.prisma.auditLog.create({
        data: {
          userId: userId ?? null,
          action,
          metadata: {
            entityType: entityType ?? null,
            entityId: entityId ?? null,
            scope: scope ?? null,
            contextId: contextId ?? null,
            status,
            ip: ip ?? null,
            userAgent: userAgent ?? null,
            requestId: requestId ?? null,
            errorMessage: errorMessage ?? null,
            ...(metadata ?? {}),
          } as Prisma.InputJsonValue,
        },
      });
    } catch (error) {
      // Audit log failure must never break the consumer.
      this.logger.error(`audit.log.persist.error action=${input.action}`, error);
    }
  }

  async createEventLog(input: CreateEventLogPayload) {
    try {
      const {
        revenue,
        countryName,
        countryCode,
        region: regionName,
        clientIp,
        responseData,
        sessionId,
        pixelId,
        eventType,
        eventId,
        userAgent,
        status,
      } = input;

      const responseDataValue =
        responseData != null
          ? typeof responseData === "string"
            ? responseData
            : JSON.stringify(responseData)
          : null;

      let regionId: string | null = null;
      if (countryCode && countryName) {
        const country = await this.prisma.country.upsert({
          where: { code: countryCode },
          update: {},
          create: {
            code: countryCode,
            name: countryName,
            isActive: true,
          },
        });

        if (regionName) {
          let region = await this.prisma.region.findFirst({
            where: {
              name: regionName,
              countryId: country.id,
            },
          });

          if (!region) {
            region = await this.prisma.region.create({
              data: {
                name: regionName,
                countryId: country.id,
              },
            });
          }
          regionId = region.id;
        }
      }

      let pwaAppId: string | null = null;
      let domainId: string | null = null;
      let teamId: string | null = null;
      let campaignId: string | null = null;
      if (sessionId) {
        const session = await this.prisma.pwaSession.findUnique({
          where: { id: sessionId },
          select: { pwaAppId: true },
        });
        if (session?.pwaAppId) {
          pwaAppId = session.pwaAppId;
          // Use PwaApp.domainId — more reliable than Domain.pwaAppId which can be null.
          const pwaApp = await this.prisma.pwaApp.findUnique({
            where: { id: session.pwaAppId },
            select: { domainId: true, teamId: true, campaignId: true },
          });
          domainId = pwaApp?.domainId ?? null;
          teamId = pwaApp?.teamId ?? null;
          campaignId = pwaApp?.campaignId ?? null;
        }
      }

      const event = await this.prisma.eventLog.create({
        data: {
          sessionId: sessionId,
          pixelId: pixelId,
          eventType: eventType,
          eventId: eventId,
          status: status,
          regionId: regionId,
          ipAddress: clientIp,
          userAgent: userAgent,
          responseData: responseDataValue,
          pwaAppId: pwaAppId,
          domainId: domainId,
        },
        select: { id: true },
      });

      const revenueValue = revenue != null ? new Prisma.Decimal(revenue) : null;
      if (revenueValue != null) {
        await this.prisma.sessionDeposit.create({
          data: {
            amount: revenueValue,
            eventLogId: event.id,
            depositedAt: new Date(),
          },
        });
      }

      if (sessionId) {
        await this.linkLogToSession(sessionId, eventType, event.id);
      }

      return { eventLogId: event.id, pwaAppId, teamId, campaignId };
    } catch (error) {
      console.error("Error creating event log:", error);
      throw error;
    }
  }

  private async linkLogToSession(
    sessionId: string,
    eventType: string,
    eventLogId: string,
  ) {
    switch (eventType) {
      case "Purchase":
        await this.prisma.pwaSession.updateMany({
          where: {
            id: sessionId,
            firstDepEventLogId: null,
          },
          data: { firstDepEventLogId: eventLogId },
        });
        break;

      case "CompleteRegistration":
        await this.prisma.pwaSession.update({
          where: { id: sessionId },
          data: { regEventLogId: eventLogId },
        });
        break;

      case "Lead":
        await this.prisma.pwaSession.update({
          where: { id: sessionId },
          data: { leadEventLogId: eventLogId },
        });
        break;

      case "Subscribe":
        await this.prisma.pwaSession.update({
          where: { id: sessionId },
          data: { subEventLogId: eventLogId },
        });
        break;

      case "PageView":
      case "ViewContent":
      default:
        await this.prisma.pwaSession.updateMany({
          where: {
            id: sessionId,
            viewContentLogId: null,
          },
          data: { viewContentLogId: eventLogId },
        });
        break;
    }
  }
}
