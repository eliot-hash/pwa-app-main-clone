import {
  Body,
  Controller,
  Get,
  Param,
  Post,
  Query,
  Req,
  UseGuards,
} from "@nestjs/common";
import { ApiBearerAuth, ApiOperation, ApiTags } from "@nestjs/swagger";
import { IsIn, IsOptional, IsString } from "class-validator";
import { JwtAuthGuard } from "../common/jwt-auth.guard";
import { SystemScopeGuard } from "../common/system-scope.guard";
import { BillingAccessGuard } from "../common/billing-access.guard";
import { BillingGrpcClient } from "./billing.grpc.client";
import { buildGrpcMetadata } from "../common/jwt-to-metadata";
import { RequireAccess } from "../../../pwa-shared/src/common/decorators/access.decorator";
import { ResourceType, ResourceAccessLevel } from "../../../pwa-shared/src";

class CreateDepositDto {
  @IsString()
  amount: string;

  @IsIn(["direct", "invoice"])
  paymentMethod: "direct" | "invoice";
}

class ManualAdjustmentDto {
  @IsString()
  amount: string;

  @IsString()
  currency: string;

  @IsString()
  reason: string;

  @IsOptional()
  @IsString()
  comment?: string;

  @IsOptional()
  @IsString()
  idempotencyKey?: string;
}

@ApiTags("Billing")
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, BillingAccessGuard)
@Controller("billing")
export class BillingHttpController {
  constructor(private readonly billing: BillingGrpcClient) {}

  @Get("team/:teamId/balance")
  @RequireAccess(ResourceType.BILLING, ResourceAccessLevel.Team)
  @ApiOperation({ summary: "Get team balance" })
  async getTeamBalance(@Param("teamId") teamId: string, @Req() req: any) {
    return this.billing.getTeamBalance(teamId, buildGrpcMetadata(req));
  }

  @Get("organization/:orgId/balance")
  @RequireAccess(ResourceType.BILLING, ResourceAccessLevel.Organization)
  @ApiOperation({ summary: "Get organization balance (sum of all teams)" })
  async getOrganizationBalance(
    @Param("orgId") orgId: string,
    @Req() req: any,
  ) {
    return this.billing.getOrganizationBalance(orgId, buildGrpcMetadata(req));
  }

  @Get("team/:teamId/operations")
  @RequireAccess(ResourceType.BILLING, ResourceAccessLevel.Team)
  @ApiOperation({ summary: "Get operations history for a team" })
  async getOperationsHistory(
    @Param("teamId") teamId: string,
    @Query("limit") limit?: string,
    @Query("offset") offset?: string,
    @Query("type") type?: string,
    @Query("dateFrom") dateFrom?: string,
    @Query("dateTo") dateTo?: string,
    @Req() req?: any,
  ) {
    return this.billing.getOperationsHistory(
      {
        teamId,
        limit: limit ? parseInt(limit, 10) : 20,
        offset: offset ? parseInt(offset, 10) : 0,
        type,
        dateFrom,
        dateTo,
      },
      buildGrpcMetadata(req),
    );
  }

  @Post("team/:teamId/deposit/create")
  @RequireAccess(ResourceType.BILLING, ResourceAccessLevel.Team)
  @ApiOperation({ summary: "Create crypto/fiat deposit payment" })
  async createDeposit(
    @Param("teamId") teamId: string,
    @Body() dto: CreateDepositDto,
    @Req() req: any,
  ) {
    return this.billing.createCryptoPayment(
      teamId,
      dto.amount,
      dto.paymentMethod,
      req.user.username,
      buildGrpcMetadata(req),
    );
  }

  @Get("team/:teamId/deposit/:paymentId/status")
  @RequireAccess(ResourceType.BILLING, ResourceAccessLevel.Team)
  @ApiOperation({ summary: "Get deposit payment status" })
  async getDepositStatus(
    @Param("paymentId") paymentId: string,
    @Req() req: any,
  ) {
    return this.billing.getPaymentStatus(paymentId, buildGrpcMetadata(req));
  }

  @Get("team/:teamId/deposit/pending")
  @RequireAccess(ResourceType.BILLING, ResourceAccessLevel.Team)
  @ApiOperation({ summary: "Get active pending deposit for a team (if any)" })
  async getPendingDeposit(@Param("teamId") teamId: string, @Req() req: any) {
    return this.billing.getPendingPayment(teamId, buildGrpcMetadata(req));
  }

  @Get("estimate")
  @RequireAccess(ResourceType.BILLING, ResourceAccessLevel.Team)
  @ApiOperation({ summary: "Get USDT estimate for a USD amount" })
  async getEstimate(
    @Query("amount") amount: string,
    @Query("currency") currency: string = "usdttrc20",
    @Req() req: any,
  ) {
    return this.billing.getEstimate(amount, currency, buildGrpcMetadata(req));
  }

  @Post("team/:teamId/manual-credit")
  @UseGuards(SystemScopeGuard)
  @ApiOperation({ summary: "Manual credit (SYSTEM scope only)" })
  async manualCredit(
    @Param("teamId") teamId: string,
    @Body() dto: ManualAdjustmentDto,
    @Req() req: any,
  ) {
    return this.billing.manualCredit(
      {
        teamId,
        amount: dto.amount,
        currency: dto.currency,
        reason: dto.reason,
        comment: dto.comment,
        createdById: req.user.id,
        createdByName: req.user.username,
        idempotencyKey: dto.idempotencyKey,
      },
      buildGrpcMetadata(req),
    );
  }

  @Post("team/:teamId/manual-debit")
  @UseGuards(SystemScopeGuard)
  @ApiOperation({ summary: "Manual debit (SYSTEM scope only)" })
  async manualDebit(
    @Param("teamId") teamId: string,
    @Body() dto: ManualAdjustmentDto,
    @Req() req: any,
  ) {
    return this.billing.manualDebit(
      {
        teamId,
        amount: dto.amount,
        currency: dto.currency,
        reason: dto.reason,
        comment: dto.comment,
        createdById: req.user.id,
        createdByName: req.user.username,
        idempotencyKey: dto.idempotencyKey,
      },
      buildGrpcMetadata(req),
    );
  }

  // ─── Organization balance ──────────────────────────────────────────────────────

  @Get("organization/:orgId/stored-balance")
  @RequireAccess(ResourceType.BILLING, ResourceAccessLevel.Organization)
  @ApiOperation({
    summary: "Get organization stored balance (for domain purchases)",
  })
  async getOrganizationStoredBalance(
    @Param("orgId") orgId: string,
    @Req() req: any,
  ) {
    return this.billing.getOrganizationStoredBalance(
      orgId,
      buildGrpcMetadata(req),
    );
  }

  @Get("organization/:orgId/operations")
  @RequireAccess(ResourceType.BILLING, ResourceAccessLevel.Organization)
  @ApiOperation({ summary: "Get organization balance operations history" })
  async getOrganizationOperationsHistory(
    @Param("orgId") orgId: string,
    @Query("limit") limit?: string,
    @Query("offset") offset?: string,
    @Query("type") type?: string,
    @Query("dateFrom") dateFrom?: string,
    @Query("dateTo") dateTo?: string,
    @Req() req?: any,
  ) {
    return this.billing.getOrganizationOperationsHistory(
      {
        orgId,
        limit: limit ? parseInt(limit, 10) : 20,
        offset: offset ? parseInt(offset, 10) : 0,
        type,
        dateFrom,
        dateTo,
      },
      buildGrpcMetadata(req),
    );
  }

  @Post("organization/:orgId/deposit/create")
  @RequireAccess(ResourceType.BILLING, ResourceAccessLevel.Organization)
  @ApiOperation({ summary: "Create crypto deposit for organization balance" })
  async createOrganizationDeposit(
    @Param("orgId") orgId: string,
    @Body() dto: CreateDepositDto,
    @Req() req: any,
  ) {
    return this.billing.createOrganizationCryptoPayment(
      orgId,
      dto.amount,
      dto.paymentMethod,
      req.user.username,
      buildGrpcMetadata(req),
    );
  }

  @Get("organization/:orgId/deposit/:paymentId/status")
  @RequireAccess(ResourceType.BILLING, ResourceAccessLevel.Organization)
  @ApiOperation({ summary: "Get organization deposit payment status" })
  async getOrganizationDepositStatus(
    @Param("paymentId") paymentId: string,
    @Req() req: any,
  ) {
    return this.billing.getOrganizationPaymentStatus(
      paymentId,
      buildGrpcMetadata(req),
    );
  }

  @Get("organization/:orgId/deposit/pending")
  @RequireAccess(ResourceType.BILLING, ResourceAccessLevel.Organization)
  @ApiOperation({ summary: "Get active pending deposit for organization (if any)" })
  async getOrganizationPendingDeposit(
    @Param("orgId") orgId: string,
    @Req() req: any,
  ) {
    return this.billing.getOrganizationPendingPayment(
      orgId,
      buildGrpcMetadata(req),
    );
  }

  @Post("organization/:orgId/manual-credit")
  @UseGuards(SystemScopeGuard)
  @ApiOperation({ summary: "Manual organization credit (SYSTEM scope only)" })
  async manualOrganizationCredit(
    @Param("orgId") orgId: string,
    @Body() dto: ManualAdjustmentDto,
    @Req() req: any,
  ) {
    return this.billing.manualOrganizationCredit(
      {
        orgId,
        amount: dto.amount,
        currency: dto.currency,
        reason: dto.reason,
        comment: dto.comment,
        createdById: req.user.id,
        createdByName: req.user.username,
        idempotencyKey: dto.idempotencyKey,
      },
      buildGrpcMetadata(req),
    );
  }

  @Post("organization/:orgId/manual-debit")
  @UseGuards(SystemScopeGuard)
  @ApiOperation({ summary: "Manual organization debit (SYSTEM scope only)" })
  async manualOrganizationDebit(
    @Param("orgId") orgId: string,
    @Body() dto: ManualAdjustmentDto,
    @Req() req: any,
  ) {
    return this.billing.manualOrganizationDebit(
      {
        orgId,
        amount: dto.amount,
        currency: dto.currency,
        reason: dto.reason,
        comment: dto.comment,
        createdById: req.user.id,
        createdByName: req.user.username,
        idempotencyKey: dto.idempotencyKey,
      },
      buildGrpcMetadata(req),
    );
  }
}
