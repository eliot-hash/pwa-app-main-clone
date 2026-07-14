import { Inject, Injectable, OnModuleInit } from "@nestjs/common";
import { ClientGrpc } from "@nestjs/microservices";
import { Metadata } from "@grpc/grpc-js";
import { lastValueFrom, Observable } from "rxjs";
import { CreateSplitDto, UpdateSplitDto } from "../../../../pwa-shared/src";

interface PwaSplitService {
  Create(data: CreateSplitDto, md?: Metadata): Observable<any>;
  FindAll(
    data: { campaignId?: string; ownerId?: string },
    md?: Metadata,
  ): Observable<any>;
  FindOne(data: { id: string }, md?: Metadata): Observable<any>;
  Update(data: UpdateSplitDto & { id: string }, md?: Metadata): Observable<any>;
  Remove(data: { id: string }, md?: Metadata): Observable<any>;
}

@Injectable()
export class SplitGrpcClient implements OnModuleInit {
  private svc!: PwaSplitService;

  constructor(@Inject("PWA_SPLIT_MANAGER_GRPC") private client: ClientGrpc) {}

  onModuleInit() {
    this.svc = this.client.getService<PwaSplitService>("PwaSplitService");
  }

  async create(dto: CreateSplitDto, metadata?: Metadata) {
    return await lastValueFrom(this.svc.Create(dto, metadata));
  }

  async findAll(
    filter: { campaignId?: string; ownerId?: string },
    metadata?: Metadata,
  ) {
    return await lastValueFrom(this.svc.FindAll(filter, metadata));
  }

  async findOne(id: string, metadata?: Metadata) {
    return await lastValueFrom(this.svc.FindOne({ id }, metadata));
  }

  async update(id: string, dto: UpdateSplitDto, metadata?: Metadata) {
    return await lastValueFrom(this.svc.Update({ ...dto, id }, metadata));
  }

  async remove(id: string, metadata?: Metadata) {
    return await lastValueFrom(this.svc.Remove({ id }, metadata));
  }
}
