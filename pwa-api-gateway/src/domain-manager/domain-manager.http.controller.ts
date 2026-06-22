import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Query,
  Req,
  UseGuards,
} from "@nestjs/common";
import { ApiBearerAuth, ApiOperation, ApiTags } from "@nestjs/swagger";
import { JwtAuthGuard } from "../common/jwt-auth.guard";
import {
  CreateDomainDto,
  DomainFilterQueryDto,
  PurchaseDomainDto,
  UpdateDomainDto,
  ScopeType,
} from "../../../pwa-shared/src";
import { DomainGrpcClient } from "./domain-manager.grpc.client";
import { buildGrpcMetadata } from "../common/jwt-to-metadata";
import { PaginationQueryDto } from "../../../pwa-shared/src";
@ApiTags("Domains")
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller("domains")
export class DomainHttpController {
  constructor(private readonly client: DomainGrpcClient) {}

  @Post()
  @ApiOperation({ summary: "Create new domain" })
  async create(@Body() dto: CreateDomainDto, @Req() req: any) {
    return this.client.create(dto, buildGrpcMetadata(req));
  }

  @Get("check")
  @ApiOperation({ summary: "Check domain availability" })
  async check(@Query("hostname") hostname: string, @Req() req: any) {
    return this.client.check(hostname, buildGrpcMetadata(req));
  }

  @Post("purchase")
  @ApiOperation({ summary: "Purchase new domain" })
  async purchase(@Body() dto: PurchaseDomainDto, @Req() req: any) {
    const user = req.user;
    const metadata = buildGrpcMetadata(req);

    // Resolve billing target from JWT scope:
    //   SYSTEM   → no billing (skip)
    //   CAMPAIGN → campaign balance (contextId = campaignId)
    //   TEAM     → team balance (contextId = teamId), resolve campaignId via org-service
    let campaignId: string | undefined;
    let teamId: string | undefined;

    if (user.scope === ScopeType.CAMPAIGN) {
      campaignId = user.contextId;
    } else if (user.scope === ScopeType.TEAM) {
      teamId = user.contextId;
    }
    // ScopeType.SYSTEM → both undefined → billing skipped in domain-manager

    return this.client.purchase(
      dto.hostname,
      metadata,
      campaignId,
      teamId,
      dto.autoRenew,
    );
  }

  @Get()
  @ApiOperation({ summary: "Get list of domains" })
  async findAll(
    @Query() pagination: PaginationQueryDto,
    @Query() filters: DomainFilterQueryDto,
    @Req() req: any,
  ) {
    return await this.client.findAll(
      pagination,
      filters,
      buildGrpcMetadata(req),
    );
  }

  @Get(":id")
  @ApiOperation({ summary: "Get domain by ID" })
  async findOne(@Param("id") id: string, @Req() req: any) {
    return await this.client.findOne(id, buildGrpcMetadata(req));
  }

  @Patch(":id")
  @ApiOperation({
    summary:
      "Update domain. Pass renew=true (optional years) to renew the domain, including expired ones",
  })
  async update(
    @Param("id") id: string,
    @Body() dto: UpdateDomainDto,
    @Req() req: any,
  ) {
    const metadata = buildGrpcMetadata(req);

    // renew=true turns the update into a renewal (charges balance by scope).
    if (dto?.renew) {
      const user = req.user;
      let campaignId: string | undefined;
      let teamId: string | undefined;

      if (user.scope === ScopeType.CAMPAIGN) {
        campaignId = user.contextId;
      } else if (user.scope === ScopeType.TEAM) {
        teamId = user.contextId;
      }

      return this.client.renew(id, metadata, dto.years, campaignId, teamId);
    }

    return await this.client.update(id, dto, metadata);
  }

  @Delete(":id")
  @ApiOperation({ summary: "Delete domain" })
  async remove(@Param("id") id: string, @Req() req: any) {
    return await this.client.remove(id, buildGrpcMetadata(req));
  }
}
