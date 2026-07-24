import {
  Body,
  Controller,
  Get,
  Param,
  Patch,
  Post,
  Req,
  UseGuards,
} from "@nestjs/common";
import { ApiBearerAuth, ApiOperation, ApiTags } from "@nestjs/swagger";
import { JwtAuthGuard } from "../../common/jwt-auth.guard";
import { InviteGrpcClient } from "./invite.grpc.client";
import { CreateInviteDto } from "../../../../pwa-shared/src";
import { buildGrpcMetadata } from "../../common/jwt-to-metadata";

@ApiTags("Invites")
@Controller("invites")
export class InviteHttpController {
  constructor(private readonly client: InviteGrpcClient) {}

  @Post()
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard)
  @ApiOperation({ summary: "Create an invite link (organization owner only)" })
  async create(@Body() dto: CreateInviteDto, @Req() req: any) {
    return this.client.create(dto, buildGrpcMetadata(req));
  }

  @Get()
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard)
  @ApiOperation({ summary: "List invite links for the organization" })
  async findAll(@Req() req: any) {
    return this.client.findAll(buildGrpcMetadata(req));
  }

  // Public — used by the registration page before a user has any session.
  @Get("validate/:token")
  @ApiOperation({ summary: "Validate an invite token (public)" })
  async validate(@Param("token") token: string) {
    return this.client.validate(token);
  }

  @Patch(":id/revoke")
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard)
  @ApiOperation({ summary: "Revoke an invite link (organization owner only)" })
  async revoke(@Param("id") id: string, @Req() req: any) {
    return this.client.revoke(id, buildGrpcMetadata(req));
  }
}
