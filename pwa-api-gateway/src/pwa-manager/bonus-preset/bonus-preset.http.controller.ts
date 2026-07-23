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
import { BonusPresetGrpcClient } from "./bonus-preset.grpc.client";
import { buildGrpcMetadata } from "../../common/jwt-to-metadata";
import { JwtAuthGuard } from "../../common/jwt-auth.guard";
import {
  CreateBonusPresetDto,
  UpdateBonusPresetDto,
} from "../../../../pwa-shared/src";

@ApiTags("Bonus Presets")
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller("bonus-presets")
export class BonusPresetHttpController {
  constructor(private readonly client: BonusPresetGrpcClient) {}

  @Post()
  @HttpCode(201)
  @ApiOperation({ summary: "Create a bonus preset (gameType + assetSlots)" })
  async create(@Body() dto: CreateBonusPresetDto, @Req() req: Request) {
    return this.client.create(dto, buildGrpcMetadata(req));
  }

  @Get()
  @HttpCode(200)
  @ApiOperation({ summary: "List bonus presets of the caller's campaign" })
  async findAll(@Req() req: Request) {
    return this.client.findAll({}, buildGrpcMetadata(req));
  }

  @Get(":id")
  @HttpCode(200)
  @ApiOperation({ summary: "Get a bonus preset by id" })
  async findOne(@Param("id") id: string, @Req() req: Request) {
    return this.client.findOne(id, buildGrpcMetadata(req));
  }

  @Put(":id")
  @HttpCode(200)
  @ApiOperation({ summary: "Update a bonus preset (name and/or assetSlots)" })
  async update(
    @Param("id") id: string,
    @Body() dto: UpdateBonusPresetDto,
    @Req() req: Request,
  ) {
    return this.client.update(id, dto, buildGrpcMetadata(req));
  }

  @Delete(":id")
  @HttpCode(200)
  @ApiOperation({ summary: "Delete a bonus preset (soft)" })
  async remove(@Param("id") id: string, @Req() req: Request) {
    return this.client.remove(id, buildGrpcMetadata(req));
  }

  @Post(":id/duplicate")
  @HttpCode(201)
  @ApiOperation({
    summary: "Duplicate a bonus preset (asset URLs copied as-is)",
  })
  async duplicate(@Param("id") id: string, @Req() req: Request) {
    return this.client.duplicate(id, buildGrpcMetadata(req));
  }
}
