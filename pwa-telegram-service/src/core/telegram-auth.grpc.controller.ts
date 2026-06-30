import { Controller } from "@nestjs/common";
import { GrpcMethod } from "@nestjs/microservices";
import { AllowAnonymous } from "../../../pwa-shared/src/modules/auth/decorators/allow-anon.decorator";
import { TelegramAuthService } from "./telegram-auth.service";
import { TelegramAuthDto } from "../common/dto/telegram-auth.dto";
import { LinkToUserDto } from "../common/dto/link-to-user.dto";
import { SessionMode } from "src/common/dto/telegram-session.dto";

@Controller()
export class TelegramAuthController {
  constructor(private readonly service: TelegramAuthService) {}

  @AllowAnonymous()
  @GrpcMethod("TelegramService", "ResolveUser")
  async resolveUser(dto: TelegramAuthDto) {
    return this.service.resolveUser(dto);
  }

  @AllowAnonymous()
  @GrpcMethod("TelegramService", "LinkToUser")
  async linkToUser(dto: LinkToUserDto) {
    return this.service.linkToUser(dto);
  }

  @AllowAnonymous()
  @GrpcMethod("TelegramService", "UnlinkTelegram")
  async unlinkTelegram(dto: { userId: string }) {
    return this.service.unlinkTelegram(dto);
  }

  @AllowAnonymous()
  @GrpcMethod("TelegramService", "InitSession")
  async initSession(dto: {
    token: string;
    mode: SessionMode;
    userId: string;
    inviteToken?: string;
  }) {
    return this.service.initSession(dto);
  }

  @AllowAnonymous()
  @GrpcMethod("TelegramService", "GetSessionStatus")
  async getSessionStatus(dto: { token: string }) {
    return this.service.getSessionStatus(dto);
  }

  @AllowAnonymous()
  @GrpcMethod("TelegramService", "HandleWebhook")
  async handleWebhook(dto: { body: string }) {
    return this.service.handleWebhook(dto.body);
  }
}
