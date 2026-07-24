import { Inject, Injectable, OnModuleInit } from "@nestjs/common";
import { ClientGrpc } from "@nestjs/microservices";
import { lastValueFrom, Observable } from "rxjs";
import { Metadata } from "@grpc/grpc-js";
import {
  PaginationQueryDto,
  UpdateOrganizationDto,
  CreateOrganizationDto,
  OrganizationFiltersQueryDto,
} from "../../../../pwa-shared/src";

interface IOrganizationGrpcService {
  Create(data: CreateOrganizationDto, md?: Metadata): Observable<any>;
  FindOne(data: { id: string }, md?: Metadata): Observable<any>;
  FindAll(
    data: {
      pagination?: PaginationQueryDto;
      filters?: OrganizationFiltersQueryDto;
    },
    md?: Metadata,
  ): Observable<any>;
  Update(data: UpdateOrganizationDto, md?: Metadata): Observable<any>;
  Delete(data: { id: string }, md?: Metadata): Observable<any>;
}

@Injectable()
export class OrganizationGrpcClient implements OnModuleInit {
  private svc!: IOrganizationGrpcService;

  constructor(
    @Inject("ORG_SERVICE_GRPC") private readonly client: ClientGrpc,
  ) {}

  onModuleInit() {
    this.svc = this.client.getService<IOrganizationGrpcService>("OrganizationService");
  }

  async create(data: CreateOrganizationDto, metadata?: Metadata) {
    return lastValueFrom(this.svc.Create(data, metadata));
  }

  async findOne(id: string, metadata?: Metadata) {
    return lastValueFrom(this.svc.FindOne({ id }, metadata));
  }

  async findAll(
    pagination?: PaginationQueryDto,
    filters?: OrganizationFiltersQueryDto,
    metadata?: Metadata,
  ) {
    return lastValueFrom(this.svc.FindAll({ pagination, filters }, metadata));
  }

  async update(
    id: string,
    data: Partial<UpdateOrganizationDto>,
    metadata?: Metadata,
  ) {
    return lastValueFrom(
      this.svc.Update({ id, ...data } as UpdateOrganizationDto, metadata),
    );
  }

  async delete(id: string, metadata?: Metadata) {
    return lastValueFrom(this.svc.Delete({ id }, metadata));
  }
}
