import { Inject, Injectable } from "@nestjs/common";
import { ClientGrpc } from "@nestjs/microservices";
import { Metadata } from "@grpc/grpc-js";
import { lastValueFrom, Observable } from "rxjs";
import {
  SignUpDto,
  RefreshDto,
  SignInDto,
  RestorePasswordDto,
  ConfirmEmailDto,
  RequestRestorePasswordDto,
} from "../../../pwa-shared/src";
import { TelegramAuthDto } from "../../../pwa-shared/src/types/auth/dto/telegram-auth.dto";

export interface LinkTelegramByBotDto {
  userId: string;
  id: number;
  firstName: string;
  lastName?: string;
  username?: string;
  photoUrl?: string;
  authDate: number;
  hash: string;
}

interface AuthService {
  SignUp(
    data: SignUpDto,
    md?: Metadata,
    opts?: Record<string, any>,
  ): Observable<any>;
  SignIn(
    data: SignInDto,
    md?: Metadata,
    opts?: Record<string, any>,
  ): Observable<any>;
  TelegramAuth(
    data: TelegramAuthDto,
    md?: Metadata,
    opts?: Record<string, any>,
  ): Observable<any>;
  GoogleAuth(
    data: { idToken: string },
    md?: Metadata,
    opts?: Record<string, any>,
  ): Observable<any>;
  LinkEmail(
    data: { email: string },
    md?: Metadata,
    opts?: Record<string, any>,
  ): Observable<any>;
  LinkGoogle(
    data: { idToken: string },
    md?: Metadata,
    opts?: Record<string, any>,
  ): Observable<any>;
  UnlinkGoogle(
    data: any,
    md?: Metadata,
    opts?: Record<string, any>,
  ): Observable<any>;
  SetPassword(
    data: { currentPassword?: string; newPassword: string },
    md?: Metadata,
    opts?: Record<string, any>,
  ): Observable<any>;
  Refresh(
    data: RefreshDto,
    md?: Metadata,
    opts?: Record<string, any>,
  ): Observable<any>;
  SignOut(
    data: any,
    md?: Metadata,
    opts?: Record<string, any>,
  ): Observable<any>;
  RequestPasswordReset(
    data: RequestRestorePasswordDto,
    md?: Metadata,
    opts?: Record<string, any>,
  ): Observable<any>;
  RestorePassword(
    data: RestorePasswordDto,
    md?: Metadata,
    opts?: Record<string, any>,
  ): Observable<any>;
  ConfirmEmail(
    data: ConfirmEmailDto,
    md?: Metadata,
    opts?: Record<string, any>,
  ): Observable<any>;
  Me(data: any, md?: Metadata, opts?: Record<string, any>): Observable<any>;
  LinkTelegramByBot(
    data: any,
    md?: Metadata,
    opts?: Record<string, any>,
  ): Observable<any>;
  ValidateToken(data: { token: string }, md?: Metadata): Observable<any>;
  CompleteInviteRegistration(
    data: { token: string; email: string; password: string },
    md?: Metadata,
    opts?: Record<string, any>,
  ): Observable<any>;
  ConsumeInvite(
    data: { token: string; userId: string },
    md?: Metadata,
    opts?: Record<string, any>,
  ): Observable<any>;
}

@Injectable()
export class AuthGrpcClient {
  private svc!: AuthService;
  constructor(@Inject("AUTH_GRPC") private client: ClientGrpc) {}
  onModuleInit() {
    this.svc = this.client.getService<AuthService>("AuthService");
  }

  async signUp(dto: SignUpDto, metadata?: Metadata) {
    return await lastValueFrom(this.svc.SignUp(dto, metadata));
  }

  async signIn(dto: SignInDto, metadata?: Metadata) {
    return await lastValueFrom(this.svc.SignIn(dto, metadata));
  }

  async refresh(dto: RefreshDto, metadata?: Metadata) {
    return await lastValueFrom(this.svc.Refresh(dto, metadata));
  }

  async signOut(metadata?: Metadata) {
    return await lastValueFrom(this.svc.SignOut({}, metadata));
  }

  async requestPasswordReset(
    dto: RequestRestorePasswordDto,
    metadata?: Metadata,
  ) {
    return await lastValueFrom(this.svc.RequestPasswordReset(dto, metadata));
  }

  async restorePassword(dto: RestorePasswordDto, metadata?: Metadata) {
    return await lastValueFrom(this.svc.RestorePassword(dto, metadata));
  }

  async confirmEmail(dto: ConfirmEmailDto, metadata?: Metadata) {
    return await lastValueFrom(this.svc.ConfirmEmail(dto, metadata));
  }

  async me(metadata?: Metadata) {
    return await lastValueFrom(this.svc.Me({}, metadata));
  }

  async linkEmail(dto: { email: string }, metadata?: Metadata) {
    return await lastValueFrom(this.svc.LinkEmail(dto, metadata));
  }

  async linkGoogle(dto: { idToken: string }, metadata?: Metadata) {
    return await lastValueFrom(
      this.svc.LinkGoogle(dto, metadata ?? new Metadata()),
    );
  }

  async unlinkGoogle(metadata?: Metadata) {
    return await lastValueFrom(
      this.svc.UnlinkGoogle({}, metadata ?? new Metadata()),
    );
  }

  async setPassword(
    dto: { currentPassword?: string; newPassword: string },
    metadata?: Metadata,
  ) {
    return await lastValueFrom(
      this.svc.SetPassword(dto, metadata ?? new Metadata()),
    );
  }

  async telegramAuth(dto: TelegramAuthDto) {
    return await lastValueFrom(this.svc.TelegramAuth(dto, new Metadata()));
  }

  async googleAuth(dto: { idToken: string }, metadata?: Metadata) {
    return await lastValueFrom(
      this.svc.GoogleAuth(dto, metadata ?? new Metadata()),
    );
  }

  async linkTelegramByBot(dto: LinkTelegramByBotDto) {
    return await lastValueFrom(this.svc.LinkTelegramByBot(dto, new Metadata()));
  }

  async validateToken(token: string) {
    return await lastValueFrom(
      this.svc.ValidateToken({ token }, new Metadata()),
    );
  }

  async completeInvite(
    dto: { token: string; email: string; password: string },
    metadata?: Metadata,
  ) {
    return await lastValueFrom(
      this.svc.CompleteInviteRegistration(dto, metadata ?? new Metadata()),
    );
  }

  async consumeInvite(
    dto: { token: string; userId: string },
    metadata?: Metadata,
  ) {
    return await lastValueFrom(
      this.svc.ConsumeInvite(dto, metadata ?? new Metadata()),
    );
  }
}
