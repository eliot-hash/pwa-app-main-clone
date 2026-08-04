import { Injectable, Logger } from "@nestjs/common";
import { PrismaService, Prisma, Status } from "../../../pwa-prisma/src";
import { CreateSplitDto, UpdateSplitDto } from "../../../pwa-shared/src";

const splitInclude = {
  domain: { select: { id: true, hostname: true } },
  items: {
    include: { pwaApp: { select: { id: true, name: true, isDeleted: true } } },
  },
} as const;

// The write methods return, alongside the split, every hostname whose binding
// changed (`touchedHosts`). The caller drops the router's cached config for
// each one, or the router keeps serving the pre-split answer until the TTL.
@Injectable()
export class SplitRepository {
  private readonly logger = new Logger(SplitRepository.name);

  constructor(private readonly prisma: PrismaService) {}

  findDomain(domainId: string) {
    return this.prisma.domain.findUnique({
      where: { id: domainId },
      include: { pwaSplit: true },
    });
  }

  findApps(ids: string[]) {
    return this.prisma.pwaApp.findMany({
      where: { id: { in: ids }, isDeleted: false },
      select: { id: true, orgId: true },
    });
  }

  // domain_id is hard-@unique while deletes are soft, so a deleted split keeps
  // holding its domain forever. Creating on such a domain must therefore REVIVE
  // the dead row (full overwrite: meta + items) instead of inserting — a plain
  // create would die on the unique constraint. An ACTIVE split on the domain is
  // rejected earlier by assertDomainFree.
  create(
    dto: CreateSplitDto,
    ctx: { orgId: string; ownerId?: string; teamId?: string | null },
  ) {
    const data = {
      name: dto.name ?? null,
      orgId: ctx.orgId,
      ownerId: ctx.ownerId ?? null,
      teamId: ctx.teamId ?? null,
      isDeleted: false,
      items: {
        create: dto.variants.map((v) => ({
          pwaAppId: v.pwaId,
          weight: v.weight,
        })),
      },
    };

    return this.prisma.$transaction(async (tx) => {
      const existing = await tx.pwaSplit.findUnique({
        where: { domainId: dto.domainId },
        select: { id: true },
      });
      let split;
      if (existing) {
        await tx.pwaSplitItem.deleteMany({ where: { splitId: existing.id } });
        split = await tx.pwaSplit.update({
          where: { id: existing.id },
          data,
          include: splitInclude,
        });
      } else {
        split = await tx.pwaSplit.create({
          data: { ...data, domainId: dto.domainId },
          include: splitInclude,
        });
      }

      // The split now holds the domain, so it must stop reading as free. Its
      // members serve through that single host from here on, so their own
      // domains are fully unbound and go back into circulation.
      const touchedHosts = [
        ...(await this.occupyDomain(tx, dto.domainId)),
        ...(await this.releaseMemberDomains(
          tx,
          dto.variants.map((v) => v.pwaId),
        )),
      ];

      return { split, touchedHosts };
    });
  }

  findAll(where: { orgId?: string; ownerId?: string }) {
    return this.prisma.pwaSplit.findMany({
      where: { isDeleted: false, ...where },
      include: splitInclude,
      orderBy: { createdAt: "desc" },
    });
  }

  findOne(id: string) {
    return this.prisma.pwaSplit.findFirst({
      where: { id, isDeleted: false },
      include: splitInclude,
    });
  }

  async update(id: string, dto: UpdateSplitDto) {
    return this.prisma.$transaction(async (tx) => {
      // Snapshot before the write: the membership diff and the domain move are
      // both computed against it.
      const before = await tx.pwaSplit.findUnique({
        where: { id },
        select: { domainId: true, items: { select: { pwaAppId: true } } },
      });

      // Moving the split onto a domain whose previous split was soft-deleted:
      // the dead row still owns domain_id (hard @unique), so clear it out of
      // the way. An ACTIVE occupant is rejected earlier by assertDomainFree.
      if (dto.domainId) {
        const occupying = await tx.pwaSplit.findUnique({
          where: { domainId: dto.domainId },
          select: { id: true, isDeleted: true },
        });
        if (occupying && occupying.id !== id && occupying.isDeleted) {
          await tx.pwaSplitItem.deleteMany({
            where: { splitId: occupying.id },
          });
          await tx.pwaSplit.delete({ where: { id: occupying.id } });
        }
      }
      if (dto.variants?.length) {
        // Full replace of the membership set.
        await tx.pwaSplitItem.deleteMany({ where: { splitId: id } });
        await tx.pwaSplitItem.createMany({
          data: dto.variants.map((v) => ({
            splitId: id,
            pwaAppId: v.pwaId,
            weight: v.weight,
          })),
        });
      }
      const split = await tx.pwaSplit.update({
        where: { id },
        data: {
          ...(dto.name !== undefined && { name: dto.name }),
          ...(dto.domainId && { domainId: dto.domainId }),
        },
        include: splitInclude,
      });

      const touchedHosts: string[] = [];

      // Domain move: the split lets go of the old host and takes the new one.
      if (before && dto.domainId && dto.domainId !== before.domainId) {
        touchedHosts.push(...(await this.freeDomain(tx, before.domainId)));
        touchedHosts.push(...(await this.occupyDomain(tx, dto.domainId)));
      }

      // Membership move: joiners hand their own domain back to the pool,
      // leavers take theirs back if it is still free.
      if (before && dto.variants?.length) {
        const wasMember = new Set(before.items.map((i) => i.pwaAppId));
        const isMember = new Set(dto.variants.map((v) => v.pwaId));
        const joined = [...isMember].filter((appId) => !wasMember.has(appId));
        const left = [...wasMember].filter((appId) => !isMember.has(appId));
        touchedHosts.push(...(await this.releaseMemberDomains(tx, joined)));
        touchedHosts.push(...(await this.restoreMemberDomains(tx, left)));
      }

      return { split, touchedHosts };
    });
  }

  async softDelete(id: string) {
    return this.prisma.$transaction(async (tx) => {
      // Flip isDeleted FIRST: restoreMemberDomains treats a domain held by a
      // live split as taken, and this split must no longer count as one.
      const split = await tx.pwaSplit.update({
        where: { id },
        data: { isDeleted: true },
        select: { domainId: true, items: { select: { pwaAppId: true } } },
      });

      const touchedHosts = [
        ...(await this.freeDomain(tx, split.domainId)),
        ...(await this.restoreMemberDomains(
          tx,
          split.items.map((i) => i.pwaAppId),
        )),
      ];

      return { touchedHosts };
    });
  }

  // Mirrors DomainManagerService.bindDomain: an occupied domain must not read
  // `active` ("free & DNS live"). `staging` is the one exception — DNS has not
  // propagated yet, so the activation worker owns the status until it has.
  // pwa_app_id is deliberately NOT set: a split fans out to several PWAs, and
  // the router only falls back to the split when the host is unbound.
  private occupiedStatus(current: Status) {
    return current === Status.staging ? {} : { status: Status.inactive };
  }

  // Mirrors unbindDomain, minus its blind overwrite: only a domain that is
  // `inactive` *because* it was occupied goes back to `active`. staging /
  // expired / error say something else about the domain and must survive.
  private freedStatus(current: Status) {
    return current === Status.inactive ? { status: Status.active } : {};
  }

  private async occupyDomain(
    tx: Prisma.TransactionClient,
    domainId: string,
  ): Promise<string[]> {
    const domain = await tx.domain.findUnique({
      where: { id: domainId },
      select: { id: true, hostname: true, status: true },
    });
    if (!domain) return [];
    const data = this.occupiedStatus(domain.status);
    if (Object.keys(data).length) {
      await tx.domain.update({ where: { id: domain.id }, data });
    }
    return [domain.hostname];
  }

  private async freeDomain(
    tx: Prisma.TransactionClient,
    domainId: string,
  ): Promise<string[]> {
    const domain = await tx.domain.findUnique({
      where: { id: domainId },
      select: { id: true, hostname: true, status: true },
    });
    if (!domain) return [];
    const data = this.freedStatus(domain.status);
    if (Object.keys(data).length) {
      await tx.domain.update({ where: { id: domain.id }, data });
    }
    return [domain.hostname];
  }

  // A member of a split serves through the split's host, so its own domain is
  // released outright — pwa_app_id cleared and the status back to free — and
  // another PWA may take it. PwaApp.domainId is left alone on purpose: it is
  // the only memory of where this PWA used to live, and restoreMemberDomains
  // reads it back when the PWA leaves the split.
  private async releaseMemberDomains(
    tx: Prisma.TransactionClient,
    pwaAppIds: string[],
  ): Promise<string[]> {
    if (!pwaAppIds.length) return [];
    const bound = await tx.domain.findMany({
      where: { pwaAppId: { in: pwaAppIds } },
      select: { id: true, hostname: true, status: true, pwaAppId: true },
    });
    for (const domain of bound) {
      const previousOwner = domain.pwaAppId;
      await tx.domain.update({
        where: { id: domain.id },
        data: { pwaAppId: null, ...this.freedStatus(domain.status) },
      });
      this.logger.log(
        `PWA ${previousOwner} joined a split: released its domain ${domain.hostname}`,
      );
    }
    return bound.map((d) => d.hostname);
  }

  // Leaving a split gives the PWA its old domain back — but only if nobody
  // claimed it while the PWA was inside the split. A taken domain is never
  // stolen back; the PWA is simply left without a live binding.
  private async restoreMemberDomains(
    tx: Prisma.TransactionClient,
    pwaAppIds: string[],
  ): Promise<string[]> {
    const hosts: string[] = [];
    for (const pwaAppId of pwaAppIds) {
      const app = await tx.pwaApp.findUnique({
        where: { id: pwaAppId },
        select: { domainId: true },
      });
      if (!app?.domainId) continue;

      const domain = await tx.domain.findUnique({
        where: { id: app.domainId },
        select: {
          id: true,
          hostname: true,
          status: true,
          pwaAppId: true,
          pwaSplit: { select: { isDeleted: true } },
        },
      });
      if (!domain) continue;
      if (domain.pwaAppId === pwaAppId) continue; // never lost it

      const takenByApp = !!domain.pwaAppId;
      const takenBySplit = !!domain.pwaSplit && !domain.pwaSplit.isDeleted;
      if (takenByApp || takenBySplit) {
        this.logger.warn(
          `PWA ${pwaAppId} left a split but its previous domain ${domain.hostname} is ` +
            (takenByApp
              ? `now bound to PWA ${domain.pwaAppId}`
              : `now held by a live split`) +
            ` — leaving the PWA without a domain`,
        );
        continue;
      }

      await tx.domain.update({
        where: { id: domain.id },
        data: { pwaAppId, ...this.occupiedStatus(domain.status) },
      });
      this.logger.log(
        `PWA ${pwaAppId} left a split: re-bound its domain ${domain.hostname}`,
      );
      hosts.push(domain.hostname);
    }
    return hosts;
  }
}
