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
import { BillingGrpcClient } from "./billing.grpc.client";
import { buildGrpcMetadata } from "../common/jwt-to-metadata";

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
}

@ApiTags("Billing")
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller("billing")
export class BillingHttpController {
  constructor(private readonly billing: BillingGrpcClient) {}

  @Get("team/:teamId/balance")
  @ApiOperation({ summary: "Get team balance" })
  async getTeamBalance(@Param("teamId") teamId: string, @Req() req: any) {
    return this.billing.getTeamBalance(teamId, buildGrpcMetadata(req));
  }

  @Get("campaign/:campaignId/balance")
  @ApiOperation({ summary: "Get campaign balance (sum of all teams)" })
  async getCampaignBalance(
    @Param("campaignId") campaignId: string,
    @Req() req: any,
  ) {
    return this.billing.getCampaignBalance(campaignId, buildGrpcMetadata(req));
  }

  @Get("team/:teamId/operations")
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
  @ApiOperation({ summary: "Get deposit payment status" })
  async getDepositStatus(
    @Param("paymentId") paymentId: string,
    @Req() req: any,
  ) {
    return this.billing.getPaymentStatus(paymentId, buildGrpcMetadata(req));
  }

  @Get("team/:teamId/deposit/pending")
  @ApiOperation({ summary: "Get active pending deposit for a team (if any)" })
  async getPendingDeposit(@Param("teamId") teamId: string, @Req() req: any) {
    return this.billing.getPendingPayment(teamId, buildGrpcMetadata(req));
  }

  @Get("estimate")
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
      },
      buildGrpcMetadata(req),
    );
  }
}
