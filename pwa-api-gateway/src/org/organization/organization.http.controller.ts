import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Query,
  UseGuards,
  Req,
} from "@nestjs/common";
import { ApiBearerAuth, ApiTags, ApiOperation } from "@nestjs/swagger";
import { OrganizationGrpcClient } from "./organization.grpc.client";
import { JwtAuthGuard } from "../../common/jwt-auth.guard";
import {
  CreateOrganizationDto,
  PaginationQueryDto,
  UpdateOrganizationDto,
  OrganizationFiltersQueryDto,
} from "../../../../pwa-shared/src";
import { buildGrpcMetadata } from "../../common/jwt-to-metadata";

@ApiTags("Organizations")
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller("organizations")
export class OrganizationHttpController {
  constructor(private readonly client: OrganizationGrpcClient) {}

  @Post()
  @ApiOperation({ summary: "Create new organization" })
  async create(@Body() dto: CreateOrganizationDto, @Req() req: any) {
    return this.client.create(
      {
        ...dto,
        ownerId: req.user?.id,
      },
      buildGrpcMetadata(req),
    );
  }

  @Get()
  @ApiOperation({ summary: "List organizations" })
  async findAll(
    @Query() pagination: PaginationQueryDto,
    @Query() filters: OrganizationFiltersQueryDto,
    @Req() req: any,
  ) {
    return this.client.findAll(pagination, filters, buildGrpcMetadata(req));
  }

  @Get(":id")
  @ApiOperation({ summary: "Get organization details" })
  async findOne(@Param("id") id: string, @Req() req: any) {
    return this.client.findOne(id, buildGrpcMetadata(req));
  }

  @Patch(":id")
  @ApiOperation({ summary: "Update organization" })
  async update(
    @Param("id") id: string,
    @Body() dto: UpdateOrganizationDto,
    @Req() req: any,
  ) {
    return this.client.update(id, dto, buildGrpcMetadata(req));
  }

  @Delete(":id")
  @ApiOperation({ summary: "Delete organization" })
  async delete(@Param("id") id: string, @Req() req: any) {
    return this.client.delete(id, buildGrpcMetadata(req));
  }
}
