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
import { SplitGrpcClient } from "./split.grpc.client";
import { buildGrpcMetadata } from "../../common/jwt-to-metadata";
import { JwtAuthGuard } from "../../common/jwt-auth.guard";
import { CreateSplitDto, UpdateSplitDto } from "../../../../pwa-shared/src";

// Split PWA: one domain fans out to several PWA configs by weight. The buyer
// picks the split domain and an array of [pwaAppId, weight].
@ApiTags("PWA Splits")
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller("pwa-splits")
export class SplitHttpController {
  constructor(private readonly client: SplitGrpcClient) {}

  @Post()
  @HttpCode(201)
  @ApiOperation({ summary: "Create a split (domain + [pwaAppId, weight][])" })
  async create(@Body() dto: CreateSplitDto, @Req() req: Request) {
    return this.client.create(dto, buildGrpcMetadata(req));
  }

  @Get()
  @HttpCode(200)
  @ApiOperation({ summary: "List splits of the caller's organization" })
  async findAll(@Req() req: Request) {
    return this.client.findAll({}, buildGrpcMetadata(req));
  }

  @Get(":id")
  @HttpCode(200)
  @ApiOperation({ summary: "Get a split by ID" })
  async findOne(@Param("id") id: string, @Req() req: Request) {
    return this.client.findOne(id, buildGrpcMetadata(req));
  }

  @Put(":id")
  @HttpCode(200)
  @ApiOperation({ summary: "Update a split (items[] is a full replace)" })
  async update(
    @Param("id") id: string,
    @Body() dto: UpdateSplitDto,
    @Req() req: Request,
  ) {
    return this.client.update(id, dto, buildGrpcMetadata(req));
  }

  @Delete(":id")
  @HttpCode(200)
  @ApiOperation({ summary: "Delete a split (soft)" })
  async remove(@Param("id") id: string, @Req() req: Request) {
    return this.client.remove(id, buildGrpcMetadata(req));
  }
}
