import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  Post,
  Put,
  Req,
  UseGuards,
} from "@nestjs/common";
import { Request } from "express";
import { ApiTags, ApiOperation, ApiBearerAuth } from "@nestjs/swagger";
import { PushSplitGrpcClient } from "./push-split.grpc.client";
import { buildGrpcMetadata } from "../../common/jwt-to-metadata";
import { JwtAuthGuard } from "../../common/jwt-auth.guard";
import {
  CreatePushSplitDto,
  UpdatePushSplitDto,
} from "../../../../pwa-shared/src";

// Split Pushes: bind ONE PWA to several push scenario sets by weight. On
// subscribe a user is assigned exactly one set (same weighted math as the PWA
// split router) and receives that set's pushes.
@ApiTags("Push Splits")
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller("push-splits")
export class PushSplitHttpController {
  constructor(private readonly client: PushSplitGrpcClient) {}

  @Post()
  @HttpCode(201)
  @ApiOperation({ summary: "Create a push split (PWA + [scenarioSetId, weight][])" })
  async create(@Body() dto: CreatePushSplitDto, @Req() req: Request) {
    return this.client.create(dto, buildGrpcMetadata(req));
  }

  @Get()
  @HttpCode(200)
  @ApiOperation({ summary: "List push splits of the caller's organization" })
  async findAll(@Req() req: Request) {
    return this.client.findAll({}, buildGrpcMetadata(req));
  }

  @Get(":id")
  @HttpCode(200)
  @ApiOperation({ summary: "Get a push split by ID" })
  async findOne(@Param("id") id: string, @Req() req: Request) {
    return this.client.findOne(id, buildGrpcMetadata(req));
  }

  @Put(":id")
  @HttpCode(200)
  @ApiOperation({ summary: "Update a push split (variants[] is a full replace)" })
  async update(
    @Param("id") id: string,
    @Body() dto: UpdatePushSplitDto,
    @Req() req: Request,
  ) {
    return this.client.update(id, dto, buildGrpcMetadata(req));
  }

  @Delete(":id")
  @HttpCode(200)
  @ApiOperation({ summary: "Delete a push split" })
  async remove(@Param("id") id: string, @Req() req: Request) {
    return this.client.remove(id, buildGrpcMetadata(req));
  }
}
