import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Query,
  Req,
  UseGuards,
} from "@nestjs/common";
import { ApiBearerAuth, ApiOperation, ApiTags, ApiBody } from "@nestjs/swagger";
import { JwtAuthGuard } from "../../common/jwt-auth.guard";
import { MemberGrpcClient } from "./member.grpc.client";
import {
  PaginationQueryDto,
  MemberFilterQueryDto,
} from "../../../../pwa-shared/src";
import { buildGrpcMetadata } from "../../common/jwt-to-metadata";

@ApiTags("Members")
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller("members")
export class MemberHttpController {
  constructor(private readonly client: MemberGrpcClient) {}

  @Get("me")
  @ApiOperation({ summary: "Get current user profile details" })
  async getMyProfile(@Req() req: any) {
    return this.client.getMyProfile(req.user.id, buildGrpcMetadata(req));
  }

  @Get()
  @ApiOperation({ summary: "Get list of members with pagination and filters" })
  async findAll(
    @Query() pagination: PaginationQueryDto,
    @Query() filters: MemberFilterQueryDto,
    @Req() req: any,
  ) {
    return this.client.findAll(pagination, filters, buildGrpcMetadata(req));
  }

  @Patch(":userId")
  @ApiOperation({ summary: "Update a user (username, email or password)" })
  @ApiBody({
    schema: {
      type: "object",
      properties: {
        email: { type: "string", format: "email" },
        password: { type: "string" },
        username: { type: "string" },
      },
    },
  })
  async updateUser(
    @Param("userId") userId: string,
    @Body() dto: { email?: string; password?: string; username?: string },
    @Req() req: any,
  ) {
    return this.client.updateUser(
      userId,
      dto.email,
      dto.password,
      dto.username,
      buildGrpcMetadata(req),
    );
  }

  @Patch(":userId/role")
  @ApiOperation({
    summary: "Change a member's role (forces the member to log out)",
  })
  @ApiBody({
    schema: {
      type: "object",
      properties: { roleId: { type: "number" } },
      required: ["roleId"],
    },
  })
  async updateMemberRole(
    @Param("userId") userId: string,
    @Body() dto: { roleId: number },
    @Req() req: any,
  ) {
    return this.client.updateMemberRole(
      userId,
      dto.roleId,
      buildGrpcMetadata(req),
    );
  }

  @Delete(":userId")
  @ApiOperation({ summary: "Delete a user and all related data" })
  async deleteUser(@Param("userId") userId: string, @Req() req: any) {
    return this.client.deleteUser(userId, buildGrpcMetadata(req));
  }
}
