import { Inject, Injectable, OnModuleInit } from "@nestjs/common";
import { ClientGrpc } from "@nestjs/microservices";
import { Metadata } from "@grpc/grpc-js";
import { firstValueFrom, Observable } from "rxjs";
import {
  ConsumeInviteResultDto,
  ValidateInviteResponseDto,
} from "../../../pwa-shared/src";

interface InviteGrpcService {
  Validate(
    data: { token: string },
    md?: Metadata,
  ): Observable<ValidateInviteResponseDto>;
  Consume(
    data: { token: string; userId: string },
    md?: Metadata,
  ): Observable<ConsumeInviteResultDto>;
}

@Injectable()
export class InviteGrpcClient implements OnModuleInit {
  private svc!: InviteGrpcService;

  constructor(@Inject("INVITE_PACKAGE") private readonly client: ClientGrpc) {}

  onModuleInit() {
    this.svc = this.client.getService<InviteGrpcService>("InviteService");
  }

  async validate(token: string): Promise<ValidateInviteResponseDto> {
    return firstValueFrom(this.svc.Validate({ token }, new Metadata()));
  }

  async consume(
    token: string,
    userId: string,
  ): Promise<ConsumeInviteResultDto> {
    return firstValueFrom(this.svc.Consume({ token, userId }, new Metadata()));
  }
}
