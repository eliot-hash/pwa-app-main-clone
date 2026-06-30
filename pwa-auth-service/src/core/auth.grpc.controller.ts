import { Controller, UseInterceptors } from "@nestjs/common";
import { GrpcMethod, RpcException } from "@nestjs/microservices";
import { AuthCoreService } from "./auth.core.service";
import { Metadata } from "@grpc/grpc-js";
import { status } from "@grpc/grpc-js";
import {
  SignUpDto,
  SignInDto,
  RefreshDto,
  RestorePasswordDto,
  ConfirmEmailDto,
  RequestRestorePasswordDto,
  Audit,
} from "../../../pwa-shared/src";
import { AllowAnonymous } from "../../../pwa-shared/src/modules/auth/decorators/allow-anon.decorator";
import { GrpcUser } from "../../../pwa-shared/src/modules/auth/decorators/grpc-user.decorator";
import { TelegramAuthDto } from "../../../pwa-shared/src/types/auth/dto/telegram-auth.dto";
import { GoogleAuthDto } from "../../../pwa-shared/src/types/auth/dto/google-auth.dto";
import { LinkGoogleDto } from "../../../pwa-shared/src/types/auth/dto/link-google.dto";
import { SetPasswordDto } from "../../../pwa-shared/src/types/auth/dto/set-password.dto";
import { LocalAuthInterceptor } from "../common/interceptors/auth.interceptor";
import { UserPayload } from "../../../pwa-shared/src/types/auth/dto/user-payload.dto";
import { SignUpOrgDto } from "../../../pwa-shared/src/types/auth/dto/sing-up-org.dto";
import { CompleteInviteRegistrationDto } from "../../../pwa-shared/src/types/auth/dto/complete-invite-registration.dto";
import { ConsumeInviteDto } from "../../../pwa-shared/src/types/org/invite/consume-invite.dto";

@Controller()
@UseInterceptors(LocalAuthInterceptor)
export class AuthGrpcController {
  constructor(private readonly auth: AuthCoreService) {}

  @AllowAnonymous()
  @GrpcMethod("AuthService", "SignUp")
  @Audit({ action: "auth.sign_up", entityType: "User" })
  async signUp(dto: SignUpDto) {
    return this.auth.signUp(dto);
  }

  @AllowAnonymous()
  @GrpcMethod("AuthService", "OrgSignUp")
  @Audit({ action: "auth.org_sign_up", entityType: "User" })
  async orgSignUp(dto: SignUpOrgDto) {
    return this.auth.orgSignUp(dto);
  }

  @AllowAnonymous()
  @GrpcMethod("AuthService", "SignIn")
  @Audit({ action: "auth.sign_in", entityType: "User" })
  async signIn(dto: SignInDto) {
    const user = await this.auth.validateUser(dto);
    return this.auth.issueTokens(user);
  }

  @AllowAnonymous()
  @GrpcMethod("AuthService", "RequestPasswordReset")
  @Audit({ action: "auth.request_password_reset", entityType: "User" })
  async requestPasswordReset(dto: RequestRestorePasswordDto) {
    return this.auth.requestPasswordReset(dto.email);
  }

  @AllowAnonymous()
  @GrpcMethod("AuthService", "RestorePassword")
  @Audit({ action: "auth.restore_password", entityType: "User" })
  async restorePassword(dto: RestorePasswordDto) {
    return this.auth.restorePassword(dto);
  }

  @AllowAnonymous()
  @GrpcMethod("AuthService", "ConfirmEmail")
  @Audit({ action: "auth.confirm_email", entityType: "User" })
  async confirmEmail(dto: ConfirmEmailDto) {
    return this.auth.confirmEmail(dto.token);
  }

  @AllowAnonymous()
  @GrpcMethod("AuthService", "ValidateToken")
  async validateToken(data: { token: string }) {
    return this.auth.validateToken(data.token);
  }

  @AllowAnonymous()
  @GrpcMethod("AuthService", "Refresh")
  async refresh(dto: RefreshDto) {
    return this.auth.refreshByToken(dto.refreshToken);
  }

  @Audit({ action: "auth.sign_out", entityType: "User" })
  @GrpcMethod("AuthService", "SignOut")
  async signOut(
    _empty: {},
    md: Metadata,
    @GrpcUser() user: UserPayload | null,
  ) {
    const authHeader = md?.get?.("authorization")?.[0];
    const token =
      typeof authHeader === "string"
        ? authHeader.replace(/^Bearer\s+/i, "")
        : undefined;
    return this.auth.singOut(user?.id, token);
  }

  @AllowAnonymous()
  @GrpcMethod("AuthService", "TelegramAuth")
  @Audit({ action: "auth.telegram_auth", entityType: "User" })
  async telegramAuth(dto: TelegramAuthDto) {
    return this.auth.telegramAuth(dto);
  }

  @AllowAnonymous()
  @GrpcMethod("AuthService", "GoogleAuth")
  @Audit({ action: "auth.google_auth", entityType: "User" })
  async googleAuth(dto: GoogleAuthDto) {
    return this.auth.googleAuth(dto);
  }

  @AllowAnonymous()
  @GrpcMethod("AuthService", "LinkTelegramByBot")
  @Audit({ action: "auth.link_telegram", entityType: "User" })
  async linkTelegramByBot(data: any) {
    const { userId, ...dto } = data;
    if (!userId)
      throw new RpcException({
        code: status.INVALID_ARGUMENT,
        message: "userId required",
      });
    return this.auth.linkTelegram(dto as TelegramAuthDto, userId);
  }

  @Audit({ action: "auth.link_email", entityType: "User" })
  @GrpcMethod("AuthService", "LinkEmail")
  async linkEmail(data: any) {
    const user = (data.user as UserPayload) ?? null;
    if (!user?.id)
      throw new RpcException({
        code: status.UNAUTHENTICATED,
        message: "Unauthorized",
      });
    return this.auth.linkEmail(data.email, user.id);
  }

  @Audit({ action: "auth.link_google", entityType: "User" })
  @GrpcMethod("AuthService", "LinkGoogle")
  async linkGoogle(data: any) {
    const user = (data.user as UserPayload) ?? null;
    if (!user?.id)
      throw new RpcException({
        code: status.UNAUTHENTICATED,
        message: "Unauthorized",
      });
    const dto: LinkGoogleDto = { idToken: data.idToken };
    return this.auth.linkGoogle(dto, user.id);
  }

  @Audit({ action: "auth.unlink_google", entityType: "User" })
  @GrpcMethod("AuthService", "UnlinkGoogle")
  async unlinkGoogle(data: any) {
    const user = (data.user as UserPayload) ?? null;
    if (!user?.id)
      throw new RpcException({
        code: status.UNAUTHENTICATED,
        message: "Unauthorized",
      });
    return this.auth.unlinkGoogle(user.id);
  }

  @Audit({ action: "auth.set_password", entityType: "User" })
  @GrpcMethod("AuthService", "SetPassword")
  async setPassword(data: any) {
    const user = (data.user as UserPayload) ?? null;
    if (!user?.id)
      throw new RpcException({
        code: status.UNAUTHENTICATED,
        message: "Unauthorized",
      });
    const dto: SetPasswordDto = {
      currentPassword: data.currentPassword,
      newPassword: data.newPassword,
    };
    return this.auth.setPassword(dto, user.id);
  }

  @GrpcMethod("AuthService", "Me")
  async me(data: any) {
    const user = (data.user as UserPayload) ?? null;
    if (!user?.id)
      throw new RpcException({
        code: status.UNAUTHENTICATED,
        message: "Unauthorized",
      });
    return this.auth.getMe(user.id);
  }

  @AllowAnonymous()
  @GrpcMethod("AuthService", "CompleteInviteRegistration")
  @Audit({ action: "auth.invite_complete", entityType: "User" })
  async completeInviteRegistration(dto: CompleteInviteRegistrationDto) {
    return this.auth.completeInviteRegistration(dto);
  }

  @AllowAnonymous()
  @GrpcMethod("AuthService", "ConsumeInvite")
  @Audit({ action: "auth.invite_consume", entityType: "User" })
  async consumeInvite(dto: ConsumeInviteDto) {
    return this.auth.consumeInvite(dto);
  }

  @AllowAnonymous()
  @GrpcMethod("AuthService", "UpdateCreds")
  @Audit({ action: "auth.update_creds", entityType: "User" })
  async updateCreds(dto: {
    userId: string;
    email?: string;
    password?: string;
  }) {
    return this.auth.updateCreds(dto);
  }

  @AllowAnonymous()
  @GrpcMethod("AuthService", "DeleteUser")
  @Audit({ action: "auth.delete_user", entityType: "User" })
  async deleteUser(dto: { userId: string }) {
    await this.auth.deleteUser(dto.userId);
    return {};
  }
}
