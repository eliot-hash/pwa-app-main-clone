import { Controller, UseInterceptors } from "@nestjs/common";
import { GrpcMethod, Payload } from "@nestjs/microservices";
import {
  CreateOrganizationDto,
  GrpcAuthInterceptor,
  PaginationQueryDto,
  Audit,
} from "../../../pwa-shared/src";
import { OrganizationService } from "./organization.service";
import { ScopeInterceptor } from "../../../pwa-shared/src/common/interceptors/scope.interceptor";
import { AllowedScopes } from "../../../pwa-shared/src/common/decorators/check-scope.decorator";
import { ScopeType, OrganizationFiltersQueryDto } from "../../../pwa-shared/src";
import { UserPayload } from "../../../pwa-shared/src/types/auth/dto/user-payload.dto";
import { GrpcUser } from "../../../pwa-shared/src/modules/auth/decorators/grpc-user.decorator";

@Controller()
@UseInterceptors(GrpcAuthInterceptor, ScopeInterceptor)
export class OrganizationGrpcController {
  constructor(private readonly service: OrganizationService) {}

  @GrpcMethod("OrganizationService", "Create")
  @AllowedScopes(ScopeType.SYSTEM, ScopeType.CAMPAIGN)
  @Audit({ action: "organization.create", entityType: "Organization" })
  async create(
    @Payload() dto: CreateOrganizationDto,
    @GrpcUser() user: UserPayload,
  ) {
    return this.service.create(dto, user.id);
  }

  @AllowedScopes(ScopeType.SYSTEM, ScopeType.CAMPAIGN)
  @GrpcMethod("OrganizationService", "FindOne")
  async findOne(@Payload() dto: { id: string }, @GrpcUser() user: UserPayload) {
    return this.service.findOne(dto.id, user);
  }

  @GrpcMethod("OrganizationService", "FindAll")
  @AllowedScopes(ScopeType.SYSTEM)
  async findAll(
    @Payload()
    {
      pagination,
      filters,
    }: {
      pagination: PaginationQueryDto;
      filters: OrganizationFiltersQueryDto;
    },
  ) {
    return this.service.findAll(pagination, filters);
  }

  async update(@Payload() dto: any, @GrpcUser() user: UserPayload) {
    return this.service.update(dto, user);
  }

  @AllowedScopes(ScopeType.SYSTEM, ScopeType.CAMPAIGN)
  @GrpcMethod("OrganizationService", "Delete")
  @Audit({ action: "organization.delete", entityType: "Organization", entityIdFrom: "arg" })
  async delete(@Payload() data: { id: string }, @GrpcUser() user: UserPayload) {
    return this.service.delete(data.id, user);
  }
}
