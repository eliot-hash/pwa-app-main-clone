import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Post,
  Req,
  UseGuards,
} from "@nestjs/common";
import { Request } from "express";
import { buildGrpcMetadata } from "../common/jwt-to-metadata";
import { AuthGrpcClient } from "./auth.grpc.client";
import {
  SignInDto,
  RefreshDto,
  SignUpDto,
  RestorePasswordDto,
  ConfirmEmailDto,
  RequestRestorePasswordDto,
  CompleteInviteRegistrationDto,
  ConsumeInviteDto,
} from "../../../pwa-shared/src";
import { JwtAuthGuard } from "../common/jwt-auth.guard";
import { ApiTags, ApiBody } from "@nestjs/swagger";

@Controller("auth")
@ApiTags("Auth")
export class AuthHttpController {
  constructor(private readonly client: AuthGrpcClient) {}

  @Post("sign-up")
  @HttpCode(200)
  async signUp(@Body() dto: SignUpDto, @Req() req: Request) {
    return this.client.signUp(dto, buildGrpcMetadata(req));
  }

  @Post("sign-in")
  @HttpCode(200)
  async signIn(@Body() dto: SignInDto, @Req() req: Request) {
    return this.client.signIn(dto, buildGrpcMetadata(req));
  }

  @Post("refresh")
  @HttpCode(200)
  async refresh(@Body() dto: RefreshDto, @Req() req: Request) {
    return this.client.refresh(dto, buildGrpcMetadata(req));
  }

  @Post("sign-out")
  @HttpCode(204)
  async signOut(@Req() req: Request) {
    return this.client.signOut(buildGrpcMetadata(req));
  }

  @Get("me")
  @UseGuards(JwtAuthGuard)
  async me(@Req() req: Request) {
    return this.client.me(buildGrpcMetadata(req));
  }

  @Post("request-password-reset")
  @HttpCode(200)
  async requestPasswordReset(
    @Body() dto: RequestRestorePasswordDto,
    @Req() req: Request,
  ) {
    return this.client.requestPasswordReset(dto, buildGrpcMetadata(req));
  }

  @Post("restore-password")
  @HttpCode(200)
  async restorePassword(@Body() dto: RestorePasswordDto, @Req() req: Request) {
    return this.client.restorePassword(dto, buildGrpcMetadata(req));
  }

  @Post("confirm-email")
  @HttpCode(200)
  async confirmEmail(@Body() dto: ConfirmEmailDto, @Req() req: Request) {
    return this.client.confirmEmail(dto, buildGrpcMetadata(req));
  }

  @Post("telegram")
  @HttpCode(200)
  @ApiBody({
    schema: {
      type: "object",
      description: "Telegram Login Widget payload",
      properties: {
        id: { type: "number" },
        first_name: { type: "string" },
        last_name: { type: "string" },
        username: { type: "string" },
        photo_url: { type: "string" },
        auth_date: { type: "number" },
        hash: { type: "string" },
      },
      required: ["id", "auth_date", "hash"],
    },
  })
  async telegramAuth(@Body() dto: any, @Req() req: Request) {
    return this.client.telegramAuth(dto);
  }

  @Post("invite/complete")
  @HttpCode(200)
  async completeInvite(
    @Body() dto: CompleteInviteRegistrationDto,
    @Req() req: Request,
  ) {
    return this.client.completeInvite(dto, buildGrpcMetadata(req));
  }

  @Post("invite/consume")
  @HttpCode(200)
  @UseGuards(JwtAuthGuard)
  async consumeInvite(@Body() dto: ConsumeInviteDto, @Req() req: any) {
    return this.client.consumeInvite(
      { token: dto.token, userId: req.user.id },
      buildGrpcMetadata(req),
    );
  }

  @Post("google")
  @HttpCode(200)
  @ApiBody({
    schema: {
      type: "object",
      properties: { idToken: { type: "string" } },
      required: ["idToken"],
    },
  })
  async googleAuth(@Body() dto: { idToken: string }, @Req() req: Request) {
    return this.client.googleAuth(dto, buildGrpcMetadata(req));
  }

  @Post("link/email")
  @HttpCode(200)
  @UseGuards(JwtAuthGuard)
  @ApiBody({
    schema: {
      type: "object",
      properties: { email: { type: "string", format: "email" } },
      required: ["email"],
    },
  })
  async linkEmail(@Body() dto: { email: string }, @Req() req: Request) {
    return this.client.linkEmail(dto, buildGrpcMetadata(req));
  }

  @Post("link/google")
  @HttpCode(200)
  @UseGuards(JwtAuthGuard)
  @ApiBody({
    schema: {
      type: "object",
      properties: { idToken: { type: "string" } },
      required: ["idToken"],
    },
  })
  async linkGoogle(@Body() dto: { idToken: string }, @Req() req: Request) {
    return this.client.linkGoogle(dto, buildGrpcMetadata(req));
  }

  @Delete("link/google")
  @HttpCode(200)
  @UseGuards(JwtAuthGuard)
  async unlinkGoogle(@Req() req: Request) {
    return this.client.unlinkGoogle(buildGrpcMetadata(req));
  }

  @Post("account/password")
  @HttpCode(200)
  @UseGuards(JwtAuthGuard)
  @ApiBody({
    schema: {
      type: "object",
      properties: {
        currentPassword: {
          type: "string",
          description: "Required when the account already has a password",
        },
        newPassword: { type: "string" },
      },
      required: ["newPassword"],
    },
  })
  async setPassword(
    @Body() dto: { currentPassword?: string; newPassword: string },
    @Req() req: Request,
  ) {
    return this.client.setPassword(dto, buildGrpcMetadata(req));
  }
}
