import { Inject, Injectable, OnModuleInit } from "@nestjs/common";
import { ClientGrpc } from "@nestjs/microservices";
import { lastValueFrom, Observable } from "rxjs";
import { Metadata } from "@grpc/grpc-js";
import { CreateDomainDto, UpdateDomainDto } from "../../../pwa-shared/src";
import {
  DomainFilterQueryDto,
  PaginationQueryDto,
} from "../../../pwa-shared/src";

interface IDomainGrpcService {
  Create(data: CreateDomainDto, metadata?: Metadata): Observable<any>;
  FindAll(
    data: { pagination: PaginationQueryDto; filters: DomainFilterQueryDto },
    metadata?: Metadata,
  ): Observable<any>;
  FindOne(data: { id: string }, metadata?: Metadata): Observable<any>;
  Update(
    data: UpdateDomainDto & { id: string },
    metadata?: Metadata,
  ): Observable<any>;
  Remove(data: { id: string }, metadata?: Metadata): Observable<any>;
  CheckDomain(data: { hostname: string }, metadata?: Metadata): Observable<any>;
  PurchaseDomain(
    data: {
      hostname: string;
      campaignId?: string;
      teamId?: string;
      autoRenew?: boolean;
    },
    metadata?: Metadata,
  ): Observable<any>;
  RenewDomain(
    data: {
      id: string;
      years?: number;
      campaignId?: string;
      teamId?: string;
    },
    metadata?: Metadata,
  ): Observable<any>;
}

@Injectable()
export class DomainGrpcClient implements OnModuleInit {
  private svc!: IDomainGrpcService;

  constructor(
    @Inject("DOMAIN_MANAGER_GRPC") private readonly client: ClientGrpc,
  ) {}

  onModuleInit() {
    this.svc = this.client.getService<IDomainGrpcService>("DomainService");
  }

  async create(dto: CreateDomainDto, metadata?: Metadata) {
    return await lastValueFrom(this.svc.Create(dto, metadata));
  }

  async check(hostname: string, metadata?: Metadata) {
    return await lastValueFrom(this.svc.CheckDomain({ hostname }, metadata));
  }

  async purchase(
    hostname: string,
    metadata?: Metadata,
    campaignId?: string,
    teamId?: string,
    autoRenew?: boolean,
  ) {
    return await lastValueFrom(
      this.svc.PurchaseDomain(
        { hostname, campaignId, teamId, autoRenew },
        metadata,
      ),
    );
  }

  async renew(
    id: string,
    metadata?: Metadata,
    years?: number,
    campaignId?: string,
    teamId?: string,
  ) {
    return await lastValueFrom(
      this.svc.RenewDomain({ id, years, campaignId, teamId }, metadata),
    );
  }

  async findAll(
    pagination: PaginationQueryDto,
    filters: DomainFilterQueryDto,
    metadata?: Metadata,
  ) {
    return await lastValueFrom(
      this.svc.FindAll({ pagination, filters }, metadata),
    );
  }

  async findOne(id: string, metadata?: Metadata) {
    return await lastValueFrom(this.svc.FindOne({ id }, metadata));
  }

  async update(id: string, dto: UpdateDomainDto, metadata?: Metadata) {
    return await lastValueFrom(this.svc.Update({ ...dto, id }, metadata));
  }

  async remove(id: string, metadata?: Metadata) {
    return await lastValueFrom(this.svc.Remove({ id }, metadata));
  }
}
