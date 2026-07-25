import { Inject, Injectable, OnModuleInit } from "@nestjs/common";
import { ClientGrpc } from "@nestjs/microservices";
import { Metadata } from "@grpc/grpc-js";
import { lastValueFrom, Observable } from "rxjs";
import {
  CreateBonusPresetDto,
  UpdateBonusPresetDto,
} from "../../../../pwa-shared/src";

interface BonusPresetService {
  Create(data: CreateBonusPresetDto, md?: Metadata): Observable<any>;
  FindAll(
    data: { campaignId?: string; ownerId?: string },
    md?: Metadata,
  ): Observable<any>;
  FindCatalog(
    data: { campaignId?: string; ownerId?: string },
    md?: Metadata,
  ): Observable<any>;
  FindOne(data: { id: string }, md?: Metadata): Observable<any>;
  Update(
    data: UpdateBonusPresetDto & { id: string },
    md?: Metadata,
  ): Observable<any>;
  Remove(data: { id: string }, md?: Metadata): Observable<any>;
  Duplicate(data: { id: string }, md?: Metadata): Observable<any>;
  CountBoundApps(data: { id: string }, md?: Metadata): Observable<any>;
}

@Injectable()
export class BonusPresetGrpcClient implements OnModuleInit {
  private svc!: BonusPresetService;

  constructor(@Inject("PWA_BONUS_MANAGER_GRPC") private client: ClientGrpc) {}

  onModuleInit() {
    this.svc = this.client.getService<BonusPresetService>("BonusPresetService");
  }

  async create(dto: CreateBonusPresetDto, metadata?: Metadata) {
    return await lastValueFrom(this.svc.Create(dto, metadata));
  }

  async findAll(
    filter: { campaignId?: string; ownerId?: string },
    metadata?: Metadata,
  ) {
    return await lastValueFrom(this.svc.FindAll(filter, metadata));
  }

  async findCatalog(metadata?: Metadata) {
    return await lastValueFrom(this.svc.FindCatalog({}, metadata));
  }

  async findOne(id: string, metadata?: Metadata) {
    return await lastValueFrom(this.svc.FindOne({ id }, metadata));
  }

  async update(id: string, dto: UpdateBonusPresetDto, metadata?: Metadata) {
    return await lastValueFrom(this.svc.Update({ ...dto, id }, metadata));
  }

  async remove(id: string, metadata?: Metadata) {
    return await lastValueFrom(this.svc.Remove({ id }, metadata));
  }

  async duplicate(id: string, metadata?: Metadata) {
    return await lastValueFrom(this.svc.Duplicate({ id }, metadata));
  }

  async countBoundApps(id: string, metadata?: Metadata) {
    return await lastValueFrom(this.svc.CountBoundApps({ id }, metadata));
  }
}
