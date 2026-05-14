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
import { JwtAuthGuard } from "../common/jwt-auth.guard";
import { SystemScopeGuard } from "../common/system-scope.guard";
import { BillingGrpcClient } from "./billing.grpc.client";
import { buildGrpcMetadata } from "../common/jwt-to-metadata";
import { mapGrpcError } from "../common/grpc-exception.map";

class CreateDepositDto {
  amount: string;
  paymentMethod: "crypto" | "fiat";
}

class ManualAdjustmentDto {
  amount: string;
  currency: string;
  reason: string;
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
    try {
      return await this.billing.getTeamBalance(teamId, buildGrpcMetadata(req));
    } catch (e) {
      throw mapGrpcError(e);
    }
  }

  @Get("campaign/:campaignId/balance")
  @ApiOperation({ summary: "Get campaign balance (sum of all teams)" })
  async getCampaignBalance(
    @Param("campaignId") campaignId: string,
    @Req() req: any,
  ) {
    try {
      return await this.billing.getCampaignBalance(
        campaignId,
        buildGrpcMetadata(req),
      );
    } catch (e) {
      throw mapGrpcError(e);
    }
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
    try {
      return await this.billing.getOperationsHistory(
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
    } catch (e) {
      throw mapGrpcError(e);
    }
  }

  @Post("team/:teamId/deposit/create")
  @ApiOperation({ summary: "Create crypto/fiat deposit payment" })
  async createDeposit(
    @Param("teamId") teamId: string,
    @Body() dto: CreateDepositDto,
    @Req() req: any,
  ) {
    try {
      return await this.billing.createCryptoPayment(
        teamId,
        dto.amount,
        dto.paymentMethod,
        buildGrpcMetadata(req),
      );
    } catch (e) {
      throw mapGrpcError(e);
    }
  }

  @Get("team/:teamId/deposit/:paymentId/status")
  @ApiOperation({ summary: "Get deposit payment status" })
  async getDepositStatus(
    @Param("paymentId") paymentId: string,
    @Req() req: any,
  ) {
    try {
      return await this.billing.getPaymentStatus(
        paymentId,
        buildGrpcMetadata(req),
      );
    } catch (e) {
      throw mapGrpcError(e);
    }
  }

  @Post("team/:teamId/manual-credit")
  @UseGuards(SystemScopeGuard)
  @ApiOperation({ summary: "Manual credit (SYSTEM scope only)" })
  async manualCredit(
    @Param("teamId") teamId: string,
    @Body() dto: ManualAdjustmentDto,
    @Req() req: any,
  ) {
    try {
      return await this.billing.manualCredit(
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
    } catch (e) {
      throw mapGrpcError(e);
    }
  }

  @Post("team/:teamId/manual-debit")
  @UseGuards(SystemScopeGuard)
  @ApiOperation({ summary: "Manual debit (SYSTEM scope only)" })
  async manualDebit(
    @Param("teamId") teamId: string,
    @Body() dto: ManualAdjustmentDto,
    @Req() req: any,
  ) {
    try {
      return await this.billing.manualDebit(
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
    } catch (e) {
      throw mapGrpcError(e);
    }
  }
}
