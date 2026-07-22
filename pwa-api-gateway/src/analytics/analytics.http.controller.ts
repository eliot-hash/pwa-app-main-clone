import {
  Controller,
  Get,
  HttpCode,
  Query,
  Req,
  UseGuards,
} from "@nestjs/common";
import { ApiBearerAuth, ApiOperation, ApiTags } from "@nestjs/swagger";
import { AnalyticsGrpcClient } from "./analytics.grpc.client";
import { GetGlobalAnalyticsQueryDto } from "./dto/get-global-analytics-query.dto";
import { buildGrpcMetadata } from "../common/jwt-to-metadata";
import { JwtAuthGuard } from "pwa-api-gateway/src/common/jwt-auth.guard";
import { GetPushAnalyticsDto } from "../../../pwa-shared/src";

@ApiBearerAuth()
@Controller("analytics")
@UseGuards(JwtAuthGuard)
@ApiTags("Analytics")
export class AnalyticsHttpController {
  constructor(private readonly client: AnalyticsGrpcClient) {}

  @Get("global")
  @HttpCode(200)
  @ApiOperation({
    summary: "Retrieves global analytics aggregated across all PWA apps.",
  })
  async getGlobalAnalytics(
    @Query() query: GetGlobalAnalyticsQueryDto,
    @Req() req: any,
  ) {
    return this.client.getGlobalAnalytics(query, buildGrpcMetadata(req));
  }

  @Get("push")
  @HttpCode(200)
  @ApiOperation({ summary: "Get push notification analytics." })
  async getPushAnalytics(@Query() query: GetPushAnalyticsDto, @Req() req: any) {
    return this.client.getPushAnalytics(query, buildGrpcMetadata(req));
  }
}
