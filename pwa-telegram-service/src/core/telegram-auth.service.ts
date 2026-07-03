import { Injectable, Logger } from "@nestjs/common";
import { RpcException } from "@nestjs/microservices";
import { status } from "@grpc/grpc-js";
import * as crypto from "crypto";
import { TelegramAuthDto } from "../common/dto/telegram-auth.dto";
import { LinkToUserDto } from "../common/dto/link-to-user.dto";
import { TelegramSessionService } from "../session/telegram-session.service";
import { TelegramBotApiService } from "../bot/telegram-bot.api.service";
import { TelegramRepository } from "./telegram.repository";
import { SessionMode } from "src/common/dto/telegram-session.dto";
import { authMessages } from "../bot/telegram-bot-ui";

@Injectable()
export class TelegramAuthService {
  private readonly logger = new Logger(TelegramAuthService.name);

  constructor(
    private readonly repo: TelegramRepository,
    private readonly sessionService: TelegramSessionService,
    private readonly botApi: TelegramBotApiService,
  ) {}

  verifyHash(dto: TelegramAuthDto): void {
    const botToken = process.env.TELEGRAM_BOT_TOKEN;
    if (!botToken) {
      throw new RpcException({
        code: status.INTERNAL,
        message: "Bot token not configured",
      });
    }

    const checkData: Record<string, string> = {};
    const fieldMapping: Record<string, string> = {
      authDate: "auth_date",
      firstName: "first_name",
      id: "id",
      lastName: "last_name",
      photoUrl: "photo_url",
      username: "username",
    };

    for (const [camelKey, snakeKey] of Object.entries(fieldMapping)) {
      const val = (dto as any)[camelKey];
      if (
        val !== undefined &&
        val !== null &&
        val !== "" &&
        val !== 0 &&
        val !== "0"
      ) {
        checkData[snakeKey] = String(val);
      }
    }

    const dataCheckString = Object.keys(checkData)
      .sort()
      .map((k) => `${k}=${checkData[k]}`)
      .join("\n");

    const secretKey = crypto.createHash("sha256").update(botToken).digest();
    const hmac = crypto
      .createHmac("sha256", secretKey)
      .update(dataCheckString)
      .digest("hex");

    if (hmac !== dto.hash) {
      throw new RpcException({
        code: status.UNAUTHENTICATED,
        message: "Invalid Telegram hash",
      });
    }

    const now = Math.floor(Date.now() / 1000);
    if (now - Number(dto.authDate) > 86400) {
      throw new RpcException({
        code: status.UNAUTHENTICATED,
        message: "Telegram auth data expired",
      });
    }
  }

  async resolveUser(dto: TelegramAuthDto): Promise<{ userId: string }> {
    this.verifyHash(dto);

    const tgId = BigInt(dto.id);
    const existing = await this.repo.findByTgId(tgId);
    if (existing) return { userId: existing.id };

    const nameParts = [dto.firstName, dto.lastName]
      .filter((p): p is string => !!p && p.trim() !== "")
      .map((p) =>
        p
          .trim()
          .replace(/\s+/g, "_")
          .replace(/[^\p{L}\p{N}_]/gu, ""),
      )
      .filter((p) => p.length > 0);
    const nameBase = nameParts.length > 0 ? nameParts.join("_") : null;
    const baseUsername = dto.username || nameBase || `tg_${dto.id}`;

    const taken = await this.repo.findByUsername(baseUsername);
    const finalUsername = taken ? `${baseUsername}_${dto.id}` : baseUsername;

    const user = await this.repo.createTelegramUser({
      username: finalUsername,
      tgId,
    });
    return { userId: user.id };
  }

  async unlinkTelegram(dto: {
    userId: string;
  }): Promise<{ success: boolean; message: string }> {
    const user = await this.repo.findById(dto.userId);

    if (!user) {
      throw new RpcException({
        code: status.NOT_FOUND,
        message: "User not found",
      });
    }

    if (!user.passwordHash) {
      throw new RpcException({
        code: status.FAILED_PRECONDITION,
        message: "Cannot unlink Telegram: account has no email/password login",
      });
    }

    if (!user.tgId) {
      return {
        success: true,
        message: "Telegram is not linked to this account",
      };
    }

    await this.repo.unlinkTgIdFromUser(dto.userId);

    return { success: true, message: "Telegram unlinked successfully" };
  }

  async linkToUser(
    dto: LinkToUserDto,
  ): Promise<{ success: boolean; message: string }> {
    this.verifyHash({
      id: dto.tgId,
      firstName: dto.firstName ?? "",
      lastName: dto.lastName,
      username: dto.username,
      photoUrl: dto.photoUrl,
      authDate: dto.authDate,
      hash: dto.hash,
    });

    const tgId = BigInt(dto.tgId);
    const existing = await this.repo.findByTgId(tgId);

    if (existing && existing.id !== dto.userId) {
      throw new RpcException({
        code: status.ALREADY_EXISTS,
        message: "This Telegram account is already linked to another user",
      });
    }

    if (existing && existing.id === dto.userId) {
      return {
        success: true,
        message: "Telegram is already linked to this account",
      };
    }

    await this.repo.linkTgIdToUser(dto.userId, tgId);

    return { success: true, message: "Telegram linked successfully" };
  }

  async initSession(dto: {
    token: string;
    mode: SessionMode;
    userId: string;
    inviteToken?: string;
  }): Promise<{ botUrl: string }> {
    const botUsername = process.env.TELEGRAM_BOT_USERNAME;
    if (!botUsername) {
      throw new RpcException({
        code: status.INTERNAL,
        message: "TELEGRAM_BOT_USERNAME not configured",
      });
    }

    await this.sessionService.create(dto.token, {
      mode: dto.mode,
      userId: dto.userId || undefined,
      status: "pending",
      inviteToken: dto.inviteToken || undefined,
    });

    return { botUrl: `https://t.me/${botUsername}?start=${dto.token}` };
  }

  async getSessionStatus(dto: { token: string }): Promise<Record<string, any>> {
    const session = await this.sessionService.get(dto.token);

    if (!session) {
      return { status: "expired", mode: "auth", userId: "" };
    }

    const result: Record<string, any> = {
      status: session.status,
      mode: session.mode,
      userId: session.userId ?? "",
    };

    if (session.inviteToken) {
      result.inviteToken = session.inviteToken;
    }

    if (session.tgData) {
      result.tgId = session.tgData.id;
      result.firstName = session.tgData.firstName ?? "";
      result.lastName = session.tgData.lastName ?? "";
      result.username = session.tgData.username ?? "";
      result.photoUrl = session.tgData.photoUrl ?? "";
      result.authDate = session.tgData.authDate;
      result.hash = session.tgData.hash;
    }

    return result;
  }

  async handleWebhook(body: string): Promise<{ ok: boolean }> {
    let update: any;
    try {
      update = JSON.parse(body);
    } catch {
      return { ok: true };
    }

    // /start TOKEN
    if (update.message?.text) {
      const text: string = update.message.text;
      if (text.startsWith("/start ")) {
        const token = text.split(" ")[1]?.trim();
        if (!token) return { ok: true };

        const session = await this.sessionService.get(token);
        if (!session || session.status !== "pending") return { ok: true };

        const from = update.message.from;
        const chatId: number = update.message.chat.id;
        const authDate = Math.floor(Date.now() / 1000);

        const tgData = {
          id: from.id as number,
          firstName: (from.first_name as string) || "",
          lastName: from.last_name as string | undefined,
          username: from.username as string | undefined,
          authDate,
          hash: this.computeHash({
            id: from.id,
            firstName: from.first_name,
            lastName: from.last_name,
            username: from.username,
            authDate,
          }),
        };

        await this.sessionService.update(token, {
          status: "started",
          chatId,
          tgData,
        });
        try {
          await this.botApi.sendConfirmButton(chatId, token, session.mode);
        } catch (e) {
          this.logger.error("sendConfirmButton failed", e);
        }
      }
      return { ok: true };
    }

    if (update.callback_query) {
      const data: string = update.callback_query.data || "";
      const callbackQueryId: string = update.callback_query.id;
      const chatId: number | undefined =
        update.callback_query.message?.chat?.id;

      if (data.startsWith("confirm:")) {
        const token = data.slice("confirm:".length);
        await this.sessionService.update(token, { status: "confirmed" });
        try {
          await this.botApi.answerCallbackQuery(
            callbackQueryId,
            authMessages.confirmed,
          );
          if (chatId)
            await this.botApi.sendMessage(chatId, authMessages.authSuccessText);
        } catch (e) {
          this.logger.error("answerCallbackQuery failed", e);
        }
      } else if (data.startsWith("cancel:")) {
        const token = data.slice("cancel:".length);
        await this.sessionService.delete(token);
        try {
          await this.botApi.answerCallbackQuery(
            callbackQueryId,
            authMessages.canceled,
          );
          if (chatId)
            await this.botApi.sendMessage(
              chatId,
              authMessages.cancelSuccessText,
            );
        } catch (e) {
          this.logger.error("answerCallbackQuery failed", e);
        }
      }
    }

    return { ok: true };
  }

  private computeHash(data: {
    id: number;
    firstName?: string;
    lastName?: string;
    username?: string;
    photoUrl?: string;
    authDate: number;
  }): string {
    const botToken = process.env.TELEGRAM_BOT_TOKEN;
    if (!botToken) {
      throw new RpcException({
        code: status.INTERNAL,
        message: "TELEGRAM_BOT_TOKEN is not configured",
      });
    }
    const checkData: Record<string, string> = {
      auth_date: String(data.authDate),
      id: String(data.id),
    };
    if (data.firstName) checkData.first_name = data.firstName;
    if (data.lastName) checkData.last_name = data.lastName;
    if (data.username) checkData.username = data.username;
    if (data.photoUrl) checkData.photo_url = data.photoUrl;

    const dataCheckString = Object.keys(checkData)
      .sort()
      .map((k) => `${k}=${checkData[k]}`)
      .join("\n");

    const secretKey = crypto.createHash("sha256").update(botToken).digest();
    return crypto
      .createHmac("sha256", secretKey)
      .update(dataCheckString)
      .digest("hex");
  }
}
