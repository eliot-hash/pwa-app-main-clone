import { Inject, Injectable, OnModuleInit } from "@nestjs/common";
import { ClientGrpc } from "@nestjs/microservices";
import { Metadata } from "@grpc/grpc-js";
import { lastValueFrom, Observable } from "rxjs";
import {
  CreatePushSplitDto,
  UpdatePushSplitDto,
} from "../../../../pwa-shared/src";

interface PushSplitService {
  Create(data: CreatePushSplitDto, md?: Metadata): Observable<any>;
  FindAll(
    data: { orgId?: string; ownerId?: string },
    md?: Metadata,
  ): Observable<any>;
  FindOne(data: { id: string }, md?: Metadata): Observable<any>;
  Update(
    data: UpdatePushSplitDto & { id: string },
    md?: Metadata,
  ): Observable<any>;
  Remove(data: { id: string }, md?: Metadata): Observable<any>;
}

@Injectable()
export class PushSplitGrpcClient implements OnModuleInit {
  private svc!: PushSplitService;

  constructor(@Inject("PWA_PUSH_SPLIT_GRPC") private client: ClientGrpc) {}

  onModuleInit() {
    this.svc = this.client.getService<PushSplitService>("PushSplitService");
  }

  async create(dto: CreatePushSplitDto, metadata?: Metadata) {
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

  async update(id: string, dto: UpdatePushSplitDto, metadata?: Metadata) {
    return await lastValueFrom(this.svc.Update({ ...dto, id }, metadata));
  }

  async remove(id: string, metadata?: Metadata) {
    return await lastValueFrom(this.svc.Remove({ id }, metadata));
  }
}
