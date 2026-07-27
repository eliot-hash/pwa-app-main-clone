import { Inject, Injectable, OnModuleInit } from "@nestjs/common";
import { ClientGrpc } from "@nestjs/microservices";
import { Metadata } from "@grpc/grpc-js";
import { lastValueFrom, Observable } from "rxjs";
import {
  CreateCloakConfigDto,
  UpdateCloakConfigDto,
} from "../../../pwa-shared/src";

interface CloakConfigService {
  Create(data: CreateCloakConfigDto, md?: Metadata): Observable<any>;
  FindAll(
    data: { orgId?: string; ownerId?: string },
    md?: Metadata,
  ): Observable<any>;
  FindOne(data: { id: string }, md?: Metadata): Observable<any>;
  Update(
    data: UpdateCloakConfigDto & { id: string },
    md?: Metadata,
  ): Observable<any>;
  Remove(data: { id: string }, md?: Metadata): Observable<any>;
}

@Injectable()
export class CloakConfigGrpcClient implements OnModuleInit {
  private svc!: CloakConfigService;

  constructor(@Inject("CLOAK_CONFIG_GRPC") private client: ClientGrpc) {}

  onModuleInit() {
    this.svc = this.client.getService<CloakConfigService>("CloakConfigService");
  }

  async create(dto: CreateCloakConfigDto, metadata?: Metadata) {
    return await lastValueFrom(this.svc.Create(dto, metadata));
  }

  async findAll(
    filter: { orgId?: string; ownerId?: string },
    metadata?: Metadata,
  ) {
    return await lastValueFrom(this.svc.FindAll(filter, metadata));
  }

  async findOne(id: string, metadata?: Metadata) {
    return await lastValueFrom(this.svc.FindOne({ id }, metadata));
  }

  async update(id: string, dto: UpdateCloakConfigDto, metadata?: Metadata) {
    return await lastValueFrom(this.svc.Update({ ...dto, id }, metadata));
  }

  async remove(id: string, metadata?: Metadata) {
    return await lastValueFrom(this.svc.Remove({ id }, metadata));
  }
}
