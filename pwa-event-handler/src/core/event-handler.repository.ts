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
    const pixelToken = await this.prisma.pixelToken.findUnique({
      where: { id: data.pixelId.toString() },
    });

    if (!pixelToken) {
      throw new RpcException({
        code: status.NOT_FOUND,
        message: `Pixel token with ID ${data.pixelId} not found.`,
      });
    }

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
          pixelId: pixelToken.id,
          queryStringRaw: data.queryStringRaw ?? null,
          pwaAppId: pwaAppId,
        },
      });
      return { session, domainId: domain?.id ?? null };
    }

    const session = await this.prisma.pwaSession.update({
      where: { id: data.sessionId },
      data: {
        pixelId: pixelToken.id,
        queryStringRaw: data.queryStringRaw ?? undefined,
        pwaAppId: pwaAppId,
      },
    });
    return { session, domainId: domain?.id ?? null };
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

  async findPixelTokenId(id: number | bigint | string) {
    return this.prisma.pixelToken.findUnique({
      where: { id: id.toString() },
    });
  }

  // Conditional update — only writes when the status actually differs, so the
  // per-event hot path never bumps the row (and its updatedAt/WAL) needlessly
  // and concurrent events for the same token don't race into a redundant write.
  async updateTokenStatus(id: string, status: Status) {
    return this.prisma.pixelToken.updateMany({
      where: { id, status: { not: status } },
      data: { status },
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
