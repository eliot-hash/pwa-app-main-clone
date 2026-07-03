import { Inject, Injectable, OnModuleInit } from "@nestjs/common";
import { ClientGrpc } from "@nestjs/microservices";
import { lastValueFrom, Observable } from "rxjs";
import { Metadata } from "@grpc/grpc-js";
import { CreateInviteDto } from "../../../../pwa-shared/src";

interface IInviteGrpcService {
  Create(data: CreateInviteDto, md?: Metadata): Observable<any>;
  FindAll(data: {}, md?: Metadata): Observable<any>;
  Validate(data: { token: string }, md?: Metadata): Observable<any>;
  Revoke(data: { id: string }, md?: Metadata): Observable<any>;
}

@Injectable()
export class InviteGrpcClient implements OnModuleInit {
  private svc!: IInviteGrpcService;

  constructor(
    @Inject("ORG_SERVICE_GRPC") private readonly client: ClientGrpc,
  ) {}

  onModuleInit() {
    this.svc = this.client.getService<IInviteGrpcService>("InviteService");
  }

  async create(data: CreateInviteDto, metadata?: Metadata) {
    return lastValueFrom(this.svc.Create(data, metadata));
  }

  async findAll(metadata?: Metadata) {
    return lastValueFrom(this.svc.FindAll({}, metadata));
  }

  async validate(token: string, metadata?: Metadata) {
    return lastValueFrom(
      this.svc.Validate({ token }, metadata ?? new Metadata()),
    );
  }

  async revoke(id: string, metadata?: Metadata) {
    return lastValueFrom(this.svc.Revoke({ id }, metadata));
  }
}
