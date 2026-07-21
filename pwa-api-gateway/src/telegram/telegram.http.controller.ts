import * as crypto from "crypto";
import {
  Body,
  Controller,
  Delete,
  HttpCode,
  Logger,
  MessageEvent,
  Post,
  Query,
  Req,
  Sse,
  UseGuards,
} from "@nestjs/common";
import { Request } from "express";
import { Observable, interval } from "rxjs";
import { concatMap, take, takeWhile } from "rxjs/operators";
import { ApiTags, ApiOperation, ApiQuery, ApiBody } from "@nestjs/swagger";

import { TelegramGrpcClient } from "./telegram.grpc.client";
import { AuthGrpcClient, LinkTelegramByBotDto } from "../auth/auth.grpc.client";
import { JwtAuthGuard } from "../common/jwt-auth.guard";

@Controller()
@ApiTags("Telegram")
export class TelegramHttpController {
  private readonly logger = new Logger(TelegramHttpController.name);

  constructor(
    private readonly telegramClient: TelegramGrpcClient,
    private readonly authClient: AuthGrpcClient,
  ) {}

  @Post("auth/telegram/init")
  @HttpCode(200)
  @ApiOperation({
    summary: "Init Telegram bot auth session",
    description:
      "Returns token + bot deep link URL. Poll /auth/telegram/status?token= via SSE. Pass inviteToken to register via an invite link.",
  })
  @ApiBody({
    required: false,
    schema: {
      type: "object",
      properties: { inviteToken: { type: "string" } },
    },
  })
  async initAuth(@Body() body: { inviteToken?: string } = {}) {
    const token = crypto.randomUUID();
    const { botUrl } = await this.telegramClient.initSession(
      token,
      "auth",
      undefined,
      body?.inviteToken,
    );
    return { token, botUrl };
  }

  @Post("auth/telegram/init-link")
  @HttpCode(200)
  @UseGuards(JwtAuthGuard)
  @ApiOperation({
    summary: "Init Telegram link session (authenticated)",
    description: "Links Telegram account to existing user. Requires JWT.",
  })
  async initLink(@Req() req: Request) {
    const userId: string =
      (req as any).user?.sub ?? (req as any).user?.id ?? "";
    const token = crypto.randomUUID();
    const { botUrl } = await this.telegramClient.initSession(
      token,
      "link",
      userId,
    );
    return { token, botUrl };
  }

  @Sse("auth/telegram/status")
  @ApiOperation({
    summary: "SSE stream for Telegram auth status",
    description:
      "Events: pending | started | confirmed (with tokens) | expired | error",
  })
  @ApiQuery({
    name: "token",
    description: "Session token from /auth/telegram/init",
  })
  status(@Query("token") token: string): Observable<MessageEvent> {
    return interval(1500).pipe(
      concatMap(async () => {
        try {
          const session = await this.telegramClient.getSessionStatus(token);

          if (session.status === "confirmed") {
            const tgDto: Omit<LinkTelegramByBotDto, "userId"> = {
              id: session.tgId,
              firstName: session.firstName,
              lastName: session.lastName,
              username: session.username,
              photoUrl: session.photoUrl,
              authDate: session.authDate,
              hash: session.hash,
            };

            let result: any;
            if (session.mode === "link" && session.userId) {
              result = await this.authClient.linkTelegramByBot({
                userId: session.userId,
                ...tgDto,
              });
            } else {
              result = await this.authClient.telegramAuth(tgDto);
              if (session.inviteToken && result?.user?.id) {
                try {
                  await this.authClient.consumeInvite({
                    token: session.inviteToken,
                    userId: result.user.id,
                  });
                } catch (e: any) {
                  this.logger.warn(
                    `consumeInvite failed: ${e?.details ?? e?.message}`,
                  );
                }
              }
            }

            return { data: { type: "confirmed", ...result } } as MessageEvent;
          }

          return {
            data: { type: session.status ?? "pending" },
          } as MessageEvent;
        } catch (err: any) {
          const message = err?.details ?? err?.message ?? "Unknown error";
          return { data: { type: "error", message } } as MessageEvent;
        }
      }),
      takeWhile(
        (event: any) =>
          event.data.type !== "confirmed" &&
          event.data.type !== "expired" &&
          event.data.type !== "error",
        true,
      ),
      take(200), // max 5 min (200 × 1.5 s)
    );
  }

  @Delete("auth/telegram/link")
  @HttpCode(200)
  @UseGuards(JwtAuthGuard)
  @ApiOperation({
    summary: "Unlink Telegram from account",
    description:
      "Only allowed for users who have email/password login. Removes tgId from the account.",
  })
  async unlinkTelegram(@Req() req: Request) {
    const userId: string =
      (req as any).user?.sub ?? (req as any).user?.id ?? "";
    return this.telegramClient.unlinkTelegram(userId);
  }

  @Post("telegram/webhook")
  @HttpCode(200)
  @ApiOperation({
    summary: "Telegram Bot webhook receiver",
    description: "Called by Telegram servers. Register via setWebhook API.",
  })
  @ApiBody({
    schema: { type: "object", description: "Raw Telegram webhook update" },
  })
  async webhook(@Body() body: any) {
    await this.telegramClient.handleWebhook(JSON.stringify(body));
    return { ok: true };
  }
}
