import { Injectable } from "@nestjs/common";
import { RpcException } from "@nestjs/microservices";
import { status } from "@grpc/grpc-js";
import { PrismaService } from "../../../pwa-prisma/src";
import { EventType, Status } from "@prisma/client";
import { UpsertSessionInput } from "../common/types/repository.types";

@Injectable()
export class EventHandlerRepository {
  constructor(private readonly prisma: PrismaService) {}

  async upsertSession(data: UpsertSessionInput) {
    // Pixels are no longer carried in the traffic — they're attached to the PWA
    // (PwaPixel M2M) and resolved at dispatch time. The session only needs to be
    // recorded and linked to the PWA.
    const domain = data.pwaDomain
      ? await this.prisma.domain.findUnique({
          where: { hostname: data.pwaDomain },
          select: { id: true, pwaAppId: true },
        })
      : null;

    // Domain.pwaAppId may be null even when a PwaApp uses this domain via PwaApp.domainId.
    // Fall back to querying PwaApp by domainId to get the correct pwaAppId.
    let pwaAppId: string | null = domain?.pwaAppId ?? null;
    if (!pwaAppId && domain?.id) {
      const pwaApp = await this.prisma.pwaApp.findFirst({
        where: { domainId: domain.id, isDeleted: false },
        select: { id: true },
      });
      pwaAppId = pwaApp?.id ?? null;
    }

    if (!data.sessionId) {
      const session = await this.prisma.pwaSession.create({
        data: {
          queryStringRaw: data.queryStringRaw ?? null,
          pwaAppId: pwaAppId,
        },
      });
      return { session, domainId: domain?.id ?? null };
    }

    const session = await this.prisma.pwaSession.update({
      where: { id: data.sessionId },
      data: {
        queryStringRaw: data.queryStringRaw ?? undefined,
        pwaAppId: pwaAppId,
      },
    });
    return { session, domainId: domain?.id ?? null };
  }

  // The pixels a PWA tracks (Advanced → Tracking Events). Each event fans out to
  // all of these. Skips tokens with no numeric pixel_id (can't build a CAPI URL).
  async getPwaPixels(pwaAppId: string) {
    const rows = await this.prisma.pwaPixel.findMany({
      where: { pwaAppId },
      select: {
        pixelToken: {
          select: {
            id: true,
            pixelId: true,
            token: true,
            status: true,
            consecutiveErrors: true,
          },
        },
      },
    });
    return rows.map((r) => r.pixelToken);
  }

  async getSessionById(id: string) {
    return this.prisma.pwaSession.findUnique({ where: { id } });
  }

  async findDomainByHostname(hostname: string) {
    return this.prisma.domain.findUnique({
      where: { hostname },
      select: { id: true, pwaAppId: true },
    });
  }

  // A failing event: flip the health status and bump the consecutive-error
  // counter atomically. Always writes (each failure is counted), so this only
  // runs on the rare error path — never on healthy traffic.
  async markTokenError(id: string, status: Status, message: string) {
    return this.prisma.pixelToken.update({
      where: { id },
      data: {
        status,
        consecutiveErrors: { increment: 1 },
        lastError: message,
        lastErrorAt: new Date(),
      },
    });
  }

  // A successful event self-heals the token. Conditional (updateMany) so the
  // per-event hot path is a no-op for already-healthy tokens — no redundant
  // write, no race on concurrent events.
  async markTokenHealthy(id: string) {
    return this.prisma.pixelToken.updateMany({
      where: {
        id,
        OR: [{ status: { not: Status.active } }, { consecutiveErrors: { gt: 0 } }],
      },
      data: {
        status: Status.active,
        consecutiveErrors: 0,
        lastError: null,
        lastErrorAt: null,
      },
    });
  }

  async getPwaEventProfileByDomain(domainName: string) {
    return this.prisma.domain.findUnique({
      where: { hostname: domainName },
      include: {
        pwaApp: {
          include: {
            eventsProfile: true,
          },
        },
      },
    });
  }

  async isSessionEventLogExists(sessionId: string, event: EventType) {
    const count = await this.prisma.eventLog.count({
      where: {
        eventType: event,
        sessionId,
      },
    });
    return count > 0;
  }
}
