import {
  Injectable,
  NotFoundException,
  ConflictException,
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
  Status,
} from "../../../pwa-shared/src";
import { Prisma } from "../../../pwa-prisma/src";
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

    // 2. Create domain record (inactive) before reservation
    const domain = await this.repository.create({
      hostname: dto.hostname,
      status: Status.inactive,
      ownerId,
    } as any);

    // 3. Reserve funds based on scope:
    //    campaignId present → campaign balance (CAMPAIGN scope)
    //    teamId present     → team balance (TEAM scope)
    //    neither            → skip billing (SYSTEM scope)
    let reservation: { reservationId: string } | null = null;
    let isCampaignReservation = false;

    if (dto.campaignId) {
      reservation = await this.billingClient.reserveCampaignDomainFunds(
        dto.campaignId,
        String(check.price),
        domain.id,
      );
      isCampaignReservation = true;
    } else if (dto.teamId) {
      reservation = await this.billingClient.reserveDomainFunds(
        dto.teamId,
        String(check.price),
        domain.id,
      );
    }

    try {
      // 4. Cloudflare zone + DNS setup
      const zone = await this.cloudflareService.createZone(dto.hostname);
      const nameservers = zone.name_servers;

      // 5. Purchase domain via Namecheap (original order: before DNS records)
      await this.namecheapService.purchaseDomain(dto.hostname, nameservers);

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

      // 6. Confirm billing charge (purchase succeeded)
      if (reservation) {
        if (isCampaignReservation) {
          await this.billingClient.confirmCampaignDomainCharge(
            reservation.reservationId,
          );
        } else {
          await this.billingClient.confirmDomainCharge(
            reservation.reservationId,
          );
        }
      }

      // 7. Update domain status to staging
      const updated = await this.repository.findOneByHostname(dto.hostname);
      if (updated) {
        await this.repository.update(updated.id, { status: Status.staging });
      }

      return updated;
    } catch (error) {
      // Refund reservation on any failure after reservation
      if (reservation) {
        try {
          if (isCampaignReservation) {
            await this.billingClient.refundCampaignDomainCharge(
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

    // Only connect the pwaApp — preserve current status so the activation worker
    // can still transition staging → active via DNS check.
    // Setting pwaAppId here is enough to mark the domain as occupied in listings.
    return this.repository.update(domainId, {
      pwaApp: { connect: { id: pwaAppId } },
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
    scope: ScopeType,
  ) {
    const where: Prisma.DomainWhereInput = {};

    if (filters?.search) {
      where.hostname = { contains: filters.search, mode: "insensitive" };
    }

    if (scope === ScopeType.SYSTEM && filters?.status) {
      where.status = filters.status as any;
      if (filters?.pwaAppId) where.pwaAppId = filters.pwaAppId;
    } else {
      where.status = { in: [Status.active, Status.staging, Status.inactive] as any };
      // Show only free domains (pwaAppId = null) unless explicitly scoped to a specific app.
      // A domain with pwaAppId set is occupied regardless of status.
      where.pwaAppId = filters?.pwaAppId ?? null;
    }

    const take = pagination.limit ?? 10;
    const skip = pagination.offset ?? 0;

    return this.repository.findAll({ where, skip, take });
  }

  async findOne(id: string) {
    const domain = await this.repository.findOne(id);
    if (!domain) throw new NotFoundException(`Domain ${id} not found`);
    return domain;
  }
  async update(id: string, data: UpdateDomainDto) {
    return this.repository.update(id, {
      hostname: data.hostname,
    });
  }

  async remove(id: string) {
    return this.repository.remove(id);
  }
}
