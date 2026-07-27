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
import { CloakConfigGrpcClient } from "./cloak-config.grpc.client";
import { buildGrpcMetadata } from "../common/jwt-to-metadata";
import { JwtAuthGuard } from "../common/jwt-auth.guard";
import {
  CreateCloakConfigDto,
  UpdateCloakConfigDto,
} from "../../../pwa-shared/src";

// Simple geo cloaking configs (name + allowed geolocations). A PWA references
// one via cloakConfigId at create time.
@ApiTags("Cloak Configs")
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller("cloak-configs")
export class CloakConfigHttpController {
  constructor(private readonly client: CloakConfigGrpcClient) {}

  @Post()
  @HttpCode(201)
  @ApiOperation({ summary: "Create a cloak config (name + allowed geos)" })
  async create(@Body() dto: CreateCloakConfigDto, @Req() req: Request) {
    return this.client.create(dto, buildGrpcMetadata(req));
  }

  @Get()
  @HttpCode(200)
  @ApiOperation({ summary: "List cloak configs of the caller's organization" })
  async findAll(@Req() req: Request) {
    return this.client.findAll({}, buildGrpcMetadata(req));
  }

  @Get(":id")
  @HttpCode(200)
  @ApiOperation({ summary: "Get a cloak config by ID" })
  async findOne(@Param("id") id: string, @Req() req: Request) {
    return this.client.findOne(id, buildGrpcMetadata(req));
  }

  @Put(":id")
  @HttpCode(200)
  @ApiOperation({ summary: "Update a cloak config (allowedGeos is a full replace)" })
  async update(
    @Param("id") id: string,
    @Body() dto: UpdateCloakConfigDto,
    @Req() req: Request,
  ) {
    return this.client.update(id, dto, buildGrpcMetadata(req));
  }

  @Delete(":id")
  @HttpCode(200)
  @ApiOperation({ summary: "Delete a cloak config" })
  async remove(@Param("id") id: string, @Req() req: Request) {
    return this.client.remove(id, buildGrpcMetadata(req));
  }
}
