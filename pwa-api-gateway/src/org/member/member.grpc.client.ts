import { Inject, Injectable, OnModuleInit } from "@nestjs/common";
import { ClientGrpc } from "@nestjs/microservices";
import { lastValueFrom, Observable } from "rxjs";
import { Metadata } from "@grpc/grpc-js";
import {
  CreateCampaignMemberDto,
  PaginationQueryDto,
  MemberFilterQueryDto,
  CreateTeamMemberDto,
} from "../../../../pwa-shared/src";

interface IMemberGrpcService {
  GetMyProfile(data: {}, md?: Metadata): Observable<any>;
  FindAll(
    data: { pagination: PaginationQueryDto; filters: MemberFilterQueryDto },
    md?: Metadata,
  ): Observable<any>;
  CreateCampaignMember(
    data: CreateCampaignMemberDto,
    md?: Metadata,
  ): Observable<any>;
  CreateTeamLead(data: CreateTeamMemberDto, md?: Metadata): Observable<any>;
  CreateTeamMember(data: CreateTeamMemberDto, md?: Metadata): Observable<any>;
  UpdateUser(
    data: { id: string; email?: string; password?: string; username?: string },
    md?: Metadata,
  ): Observable<any>;
  UpdateMemberRole(
    data: { userId: string; roleId: number },
    md?: Metadata,
  ): Observable<any>;
  DeleteUser(data: { userId: string }, md?: Metadata): Observable<any>;
}

@Injectable()
export class MemberGrpcClient implements OnModuleInit {
  private svc!: IMemberGrpcService;

  constructor(
    @Inject("ORG_SERVICE_GRPC") private readonly client: ClientGrpc,
  ) {}

  onModuleInit() {
    this.svc = this.client.getService<IMemberGrpcService>("MemberService");
  }

  async getMyProfile(id: string, metadata?: Metadata) {
    return lastValueFrom(this.svc.GetMyProfile({}, metadata));
  }

  async findAll(
    pagination: PaginationQueryDto,
    filters: MemberFilterQueryDto,
    metadata?: Metadata,
  ) {
    return lastValueFrom(this.svc.FindAll({ pagination, filters }, metadata));
  }

  async createCampaignMember(
    dto: CreateCampaignMemberDto,
    metadata?: Metadata,
  ) {
    return lastValueFrom(this.svc.CreateCampaignMember(dto, metadata));
  }

  async createTeamLead(dto: CreateTeamMemberDto, metadata?: Metadata) {
    return lastValueFrom(this.svc.CreateTeamLead(dto, metadata));
  }

  async createTeamMember(dto: CreateTeamMemberDto, metadata?: Metadata) {
    return lastValueFrom(this.svc.CreateTeamMember(dto, metadata));
  }

  async updateUser(
    id: string,
    email?: string,
    password?: string,
    username?: string,
    metadata?: Metadata,
  ) {
    return lastValueFrom(
      this.svc.UpdateUser({ id, email, password, username }, metadata),
    );
  }

  async updateMemberRole(
    userId: string,
    roleId: number,
    metadata?: Metadata,
  ) {
    return lastValueFrom(
      this.svc.UpdateMemberRole({ userId, roleId }, metadata),
    );
  }

  async deleteUser(userId: string, metadata?: Metadata) {
    return lastValueFrom(this.svc.DeleteUser({ userId }, metadata));
  }
}
