import {
  Injectable,
  NotFoundException,
  ConflictException,
  BadRequestException,
  Logger,
} from "@nestjs/common";
import { DomainManagerRepository } from "./domain-manager.repository";
import {
  CreateDomainDto,
  UpdateDomainDto,
  DomainFilterQueryDto,
  PaginationQueryDto,
  ScopeType,
  PurchaseDomainDto,
  RenewDomainRequestDto,
  Status,
  ResourceType,
  ResourceAccessLevel,
  UserPayload,
} from "../../../pwa-shared/src";
import { buildScopeFilter } from "../../../pwa-shared/src/common/access/build-scope-filter";
import { Prisma, Domain } from "../../../pwa-prisma/src";
import { NamecheapService } from "./namecheap.service";
import { CloudflareService } from "./cloudflare.service";
import { BillingGrpcClient } from "./billing.grpc.client";

@Injectable()
export class DomainManagerService {
  private readonly logger = new Logger(DomainManagerService.name);

  constructor(
    private readonly repository: DomainManagerRepository,
    private readonly namecheapService: NamecheapService,
    private readonly cloudflareService: CloudflareService,
    private readonly billingClient: BillingGrpcClient,
  ) {}

  async create(dto: CreateDomainDto) {
    try {
      return await this.repository.create({
        hostname: dto.hostname,
        status: "active",
        autoRenew: dto.autoRenew ?? false,
      });
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === "P2002"
      ) {
        throw new ConflictException("Hostname already exists");
      }
      throw error;
    }
  }

  async purchaseDomain(dto: PurchaseDomainDto, ownerId: string) {
    // 1. Get actual price from Namecheap (source of truth)
    const check = await this.namecheapService.checkDomain(dto.hostname);

    // 2. Check upfront whether the hostname is genuinely taken. Failed
    //    purchases now roll their row back, but rows left by older versions
    //    (inactive, unbound) may still exist; reuse such a row so the retry
    //    doesn't hit the hostname unique constraint.
    const existing = await this.repository.findOneByHostname(dto.hostname);
    if (existing) {
      const taken =
        existing.pwaAppId != null ||
        existing.status === Status.active ||
        existing.status === Status.staging;
      if (taken) {
        throw new ConflictException(`Domain ${dto.hostname} already exists`);
      }
    }

    // 3. Reserve funds BEFORE touching the domain record, so a failed
    //    reservation (e.g. insufficient balance) never creates/updates a
    //    domain row. Keyed by hostname since the domain row may not exist yet.
    //    orgId present → organization balance (CAMPAIGN scope)
    //    teamId present     → team balance (TEAM scope)
    //    neither            → skip billing (SYSTEM scope)
    let reservation: { reservationId: string } | null = null;
    let isOrganizationReservation = false;

    if (dto.orgId) {
      reservation = await this.billingClient.reserveOrganizationDomainFunds(
        dto.orgId,
        String(check.price),
        dto.hostname,
      );
      isOrganizationReservation = true;
    } else if (dto.teamId) {
      reservation = await this.billingClient.reserveDomainFunds(
        dto.teamId,
        String(check.price),
        dto.hostname,
      );
    }

    // 4. Create (or reuse the leftover) inactive domain record now that funds
    //    are secured.
    let domain: Domain | undefined;
    let purchased = false;
    let charged = false;
    try {
      if (existing) {
        domain = await this.repository.update(existing.id, {
          status: Status.inactive,
          autoRenew: dto.autoRenew ?? false,
          owner: { connect: { id: ownerId } },
          ...(dto.teamId ? { team: { connect: { id: dto.teamId } } } : {}),
        });
      } else {
        domain = await this.repository.create({
          hostname: dto.hostname,
          status: Status.inactive,
          ownerId,
          autoRenew: dto.autoRenew ?? false,
          ...(dto.teamId ? { teamId: dto.teamId } : {}),
        });
      }

      // 5. Cloudflare zone + DNS setup
      const zone = await this.cloudflareService.createZone(dto.hostname);
      const nameservers = zone.name_servers;

      // 6. Purchase domain via Namecheap (original order: before DNS records)
      await this.namecheapService.purchaseDomain(dto.hostname, nameservers);
      purchased = true;

      try {
        await this.namecheapService.setCustomNameservers(
          dto.hostname,
          nameservers,
        );
        this.logger.log(
          `Set custom nameservers for ${dto.hostname}: ${nameservers.join(", ")}`,
        );
      } catch (error) {
        this.logger.error(
          `Failed to set custom nameservers for ${dto.hostname}`,
          error,
        );
        throw error;
      }

      const originIp = this.cloudflareService.getOriginIp();

      await this.cloudflareService.createDnsRecord(zone.id, {
        type: "A",
        name: "@",
        content: originIp,
      });

      try {
        await this.cloudflareService.updateSslMode(zone.id, "flexible");
      } catch (error) {
        this.logger.warn(
          `Failed to set SSL mode to flexible for ${dto.hostname}: ${error instanceof Error ? error.message : String(error)}`,
        );
      }

      await this.cloudflareService.createDnsRecord(zone.id, {
        type: "A",
        name: "www",
        content: originIp,
      });

      // 7. Confirm billing charge (purchase succeeded)
      if (reservation) {
        if (isOrganizationReservation) {
          await this.billingClient.confirmOrganizationDomainCharge(
            reservation.reservationId,
          );
        } else {
          await this.billingClient.confirmDomainCharge(
            reservation.reservationId,
          );
        }
        charged = true;
      }

      // 8. Fetch the registrar expiry date so the local record reflects the
      //    real domain lifetime (used for listings and auto-renewal).
      let expiresAt: Date | null = null;
      try {
        const info = await this.namecheapService.getDomainInfo(dto.hostname);
        expiresAt = info.expiresAt;
      } catch (error) {
        this.logger.warn(
          `Could not fetch expiry date for ${dto.hostname}: ${error instanceof Error ? error.message : String(error)}`,
        );
      }

      // 9. Update domain status to staging (+ expiry date if available)
      const updated = await this.repository.findOneByHostname(dto.hostname);
      if (updated) {
        await this.repository.update(updated.id, {
          status: Status.staging,
          ...(expiresAt ? { expiresAt } : {}),
        });
      }

      return this.repository.findOneByHostname(dto.hostname);
    } catch (error) {
      if (purchased) {
        // The registrar purchase went through — the money is spent and the
        // domain is owned, so there is nothing to roll back. Keep the row
        // (inactive) for recovery and make sure the client is charged.
        if (reservation && !charged) {
          try {
            if (isOrganizationReservation) {
              await this.billingClient.confirmOrganizationDomainCharge(
                reservation.reservationId,
              );
            } else {
              await this.billingClient.confirmDomainCharge(
                reservation.reservationId,
              );
            }
          } catch (confirmErr) {
            this.logger.error(
              `Failed to confirm charge ${reservation.reservationId} for purchased domain ${dto.hostname}`,
              confirmErr,
            );
          }
        }
        this.logger.error(
          `Domain ${dto.hostname} was purchased at the registrar but post-purchase setup failed; row kept for recovery`,
          error instanceof Error ? error.stack : String(error),
        );
        throw error;
      }

      // Purchase never happened → full rollback: refund the reservation and
      // remove the domain row so a failed attempt leaves no trace behind.
      if (reservation) {
        try {
          if (isOrganizationReservation) {
            await this.billingClient.refundOrganizationDomainCharge(
              reservation.reservationId,
            );
          } else {
            await this.billingClient.refundDomainCharge(
              reservation.reservationId,
            );
          }
        } catch (refundErr) {
          this.logger.error(
            `Failed to refund reservation ${reservation.reservationId} for domain ${dto.hostname}`,
            refundErr,
          );
        }
      }
      if (domain) {
        try {
          await this.repository.remove(domain.id);
        } catch (removeErr) {
          this.logger.error(
            `Failed to roll back domain row ${domain.id} (${dto.hostname}) after failed purchase`,
            removeErr,
          );
        }
      }
      throw error;
    }
  }

  async checkDomain(hostname: string) {
    return this.namecheapService.checkDomain(hostname);
  }

  async bindDomain(domainId: string, pwaAppId: string) {
    const domain = await this.repository.findOne(domainId);
    if (!domain) {
      throw new NotFoundException(`Domain ${domainId} not found`);
    }

    // An occupied domain must not read as `active` ("free & DNS live"). Flip it
    // to `inactive` on bind — UNLESS it's still `staging` (DNS not propagated
    // yet): leave that untouched so the activation worker can finish. When DNS
    // comes up the worker sets it `inactive` (occupied) instead of `active`,
    // because a PWA is now bound. unbindDomain flips it back to active. The
    // router serves purely by hostname (no status filter), so this is
    // display/listing-only and never affects serving.
    return this.repository.update(domainId, {
      pwaApp: { connect: { id: pwaAppId } },
      ...(domain.status !== Status.staging && { status: Status.inactive }),
    });
  }

  async unbindDomain(domainId: string) {
    const domain = await this.repository.findOne(domainId);
    if (!domain) {
      this.logger.warn(
        `Cannot unbind domain ${domainId} because it was not found`,
      );
      return null;
    }

    return this.repository.update(domainId, {
      status: Status.active,
      pwaApp: { disconnect: true },
    });
  }

  async findAll(
    pagination: PaginationQueryDto,
    filters: DomainFilterQueryDto,
    user: UserPayload,
  ) {
    const where: Prisma.DomainWhereInput = {};

    if (filters?.search) {
      where.hostname = { contains: filters.search, mode: "insensitive" };
    }

    if (user.scope === ScopeType.SYSTEM && filters?.status) {
      where.status = filters.status as Status;
      if (filters?.pwaAppId) where.pwaAppId = filters.pwaAppId;
    } else {
      where.status = {
        in: [Status.active, Status.staging, Status.inactive],
      };
      // General listing shows everything the user has scope access to,
      // occupied or not; only an explicit pwaAppId narrows it down.
      if (filters?.pwaAppId) where.pwaAppId = filters.pwaAppId;
    }

    // SYSTEM sees every domain; everyone else is restricted to the domains
    // their access level allows.
    if (user.scope !== ScopeType.SYSTEM) {
      where.AND = [await this.buildDomainScopeFilter(user)];
    }

    const take = pagination.limit ?? 10;
    const skip = pagination.offset ?? 0;

    return this.repository.findAll({ where, skip, take });
  }

  private async buildDomainScopeFilter(
    user: UserPayload,
  ): Promise<Prisma.DomainWhereInput> {
    const level = user.access?.domainsAccess ?? ResourceAccessLevel.None;

    // Domain has no orgId/teamId that's reliably populated (most domains
    // are only linked via ownerId), so Organization/Team access must also
    // match domains owned by *any* other member of the same organization/team —
    // not just the requesting user — or teammates' domains stay invisible.
    if (level === ResourceAccessLevel.Organization) {
      const orgId = user.orgId ?? user.contextId;
      const memberIds = orgId
        ? await this.repository.findOrganizationMemberIds(orgId)
        : [];
      return {
        OR: [
          { team: { orgId } },
          {
            teamId: null,
            ownerId: { in: memberIds.length ? memberIds : [user.id] },
          },
        ],
      };
    }

    if (level === ResourceAccessLevel.Team) {
      const teamId = user.contextId;
      const memberIds = teamId
        ? await this.repository.findTeamMemberIds(teamId)
        : [];
      return {
        OR: [
          { teamId },
          { ownerId: { in: memberIds.length ? memberIds : [user.id] } },
        ],
      };
    }

    // Own → ownerId; None → PERMISSION_DENIED.
    return buildScopeFilter(
      user,
      ResourceType.DOMAINS,
    ) as Prisma.DomainWhereInput;
  }

  async findOne(id: string, user: UserPayload) {
    const domain =
      user.scope === ScopeType.SYSTEM
        ? await this.repository.findOne(id)
        : await this.repository.findOneScoped(
            id,
            await this.buildDomainScopeFilter(user),
          );
    if (!domain) throw new NotFoundException(`Domain ${id} not found`);
    return domain;
  }
  async update(id: string, data: UpdateDomainDto) {
    const updateData: Prisma.DomainUpdateInput = {};
    if (data.hostname !== undefined) updateData.hostname = data.hostname;
    if ((data as any).status !== undefined)
      updateData.status = (data as any).status;
    if (data.autoRenew !== undefined) updateData.autoRenew = data.autoRenew;
    return this.repository.update(id, updateData);
  }

  /**
   * Renews a domain (including already-expired ones) via Namecheap.
   * Validates renewability against the registrar, charges the relevant balance,
   * then renews and reactivates the domain (and its bound PWA app).
   */
  async renewDomain(dto: RenewDomainRequestDto) {
    const years = dto.years ?? 1;

    const domain = await this.repository.findOne(dto.id);
    if (!domain) {
      throw new NotFoundException(`Domain ${dto.id} not found`);
    }

    // 1. Validate that the domain can still be renewed via Namecheap.
    let info: Awaited<ReturnType<NamecheapService["getDomainInfo"]>>;
    try {
      info = await this.namecheapService.getDomainInfo(domain.hostname);
    } catch (error) {
      this.logger.error(
        `Failed to fetch Namecheap info for ${domain.hostname}`,
        error,
      );
      throw new BadRequestException(
        `Domain ${domain.hostname} cannot be renewed: not found at registrar`,
      );
    }

    const renewableStatuses = ["ok", "expired", "active"];
    if (info.status && !renewableStatuses.includes(info.status.toLowerCase())) {
      throw new BadRequestException(
        `Domain ${domain.hostname} cannot be renewed (registrar status: ${info.status}). It may require redemption/reactivation.`,
      );
    }

    // 2. Resolve renewal price for billing.
    const { price } = await this.namecheapService.getRenewalPrice(
      domain.hostname,
    );

    // 3. Reserve funds based on scope (mirrors purchaseDomain).
    let reservation: { reservationId: string } | null = null;
    let isOrganizationReservation = false;

    if (dto.orgId) {
      reservation = await this.billingClient.reserveOrganizationDomainFunds(
        dto.orgId,
        String(price * years),
        domain.id,
      );
      isOrganizationReservation = true;
    } else if (dto.teamId) {
      reservation = await this.billingClient.reserveDomainFunds(
        dto.teamId,
        String(price * years),
        domain.id,
      );
    }

    try {
      // 4. Renew via Namecheap.
      const result = await this.namecheapService.renewDomain(
        domain.hostname,
        years,
      );

      // 5. Confirm billing charge.
      if (reservation) {
        if (isOrganizationReservation) {
          await this.billingClient.confirmOrganizationDomainCharge(
            reservation.reservationId,
          );
        } else {
          await this.billingClient.confirmDomainCharge(
            reservation.reservationId,
          );
        }
      }

      // 6. Reactivate the domain and its bound PWA app.
      await this.repository.update(domain.id, {
        status: Status.active,
        ...(result.expiresAt ? { expiresAt: result.expiresAt } : {}),
      });

      if (domain.pwaAppId) {
        await this.repository.reactivatePwaApp(domain.pwaAppId);
      }

      this.logger.log(
        `Domain ${domain.hostname} renewed for ${years} year(s); new expiry: ${result.expiresAt?.toISOString() ?? "unknown"}`,
      );

      return this.repository.findOne(domain.id);
    } catch (error) {
      if (reservation) {
        try {
          if (isOrganizationReservation) {
            await this.billingClient.refundOrganizationDomainCharge(
              reservation.reservationId,
            );
          } else {
            await this.billingClient.refundDomainCharge(
              reservation.reservationId,
            );
          }
        } catch (refundErr) {
          this.logger.error(
            `Failed to refund reservation ${reservation.reservationId} for domain ${domain.hostname}`,
            refundErr,
          );
        }
      }
      throw error;
    }
  }

  async remove(id: string) {
    return this.repository.remove(id);
  }
}
