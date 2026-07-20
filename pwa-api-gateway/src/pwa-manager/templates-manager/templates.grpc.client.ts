import { Inject, Injectable, OnModuleInit } from "@nestjs/common";
import { ClientGrpc } from "@nestjs/microservices";
import { Metadata } from "@grpc/grpc-js";
import { lastValueFrom, Observable } from "rxjs";
import {
  CreatePwaFromTemplateDto,
  CreateTemplateDto,
  CreateTemplateFromPwaDto,
  TemplatesFiltersQueryDto,
  UpdateTemplateDto,
} from "../../../../pwa-shared/src";

interface PwaTemplatesService {
  Create(data: CreateTemplateDto, md?: Metadata): Observable<any>;
  FindAll(data: TemplatesFiltersQueryDto, md?: Metadata): Observable<any>;
  FindOne(data: { id: string }, md?: Metadata): Observable<any>;
  Update(
    data: UpdateTemplateDto & { id: string },
    md?: Metadata,
  ): Observable<any>;
  Remove(data: { id: string }, md?: Metadata): Observable<any>;
  CreateFromPwa(data: CreateTemplateFromPwaDto, md?: Metadata): Observable<any>;
  CreatePwaFromTemplate(
    data: CreatePwaFromTemplateDto,
    md?: Metadata,
  ): Observable<any>;
}

@Injectable()
export class TemplatesGrpcClient implements OnModuleInit {
  private svc!: PwaTemplatesService;

  constructor(
    @Inject("PWA_TEMPLATES_MANAGER_GRPC") private client: ClientGrpc,
  ) {}

  onModuleInit() {
    this.svc = this.client.getService<PwaTemplatesService>(
      "PwaTemplatesService",
    );
  }

  async create(dto: CreateTemplateDto, metadata?: Metadata) {
    return await lastValueFrom(this.svc.Create(dto, metadata));
  }

  async findAll(filters: TemplatesFiltersQueryDto, metadata?: Metadata) {
    return await lastValueFrom(this.svc.FindAll(filters, metadata));
  }

  async findOne(id: string, metadata?: Metadata) {
    return await lastValueFrom(this.svc.FindOne({ id }, metadata));
  }

  async update(id: string, dto: UpdateTemplateDto, metadata?: Metadata) {
    return await lastValueFrom(this.svc.Update({ ...dto, id }, metadata));
  }

  async remove(id: string, metadata?: Metadata) {
    return await lastValueFrom(this.svc.Remove({ id }, metadata));
  }

  async createFromPwa(dto: CreateTemplateFromPwaDto, metadata?: Metadata) {
    return await lastValueFrom(this.svc.CreateFromPwa(dto, metadata));
  }

  async createPwaFromTemplate(
    dto: CreatePwaFromTemplateDto,
    metadata?: Metadata,
  ) {
    return await lastValueFrom(this.svc.CreatePwaFromTemplate(dto, metadata));
  }
}
