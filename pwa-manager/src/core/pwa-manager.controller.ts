import { Controller, UseInterceptors } from "@nestjs/common";
import { GrpcMethod, Payload } from "@nestjs/microservices";
import { PwaManagerCoreService } from "./pwa-manager.core.service";
import {
  CreateAppDto,
  UpdateAppDto,
  GrpcAuthInterceptor,
  PaginationQueryDto,
  PwaAppFiltersQueryDto,
  WorkingObjectType,
} from "../../../pwa-shared/src";
import { UserPayload } from "../../../pwa-shared/src/types/auth/dto/user-payload.dto";
import { GrpcUser } from "../../../pwa-shared/src/modules/auth/decorators/grpc-user.decorator";
import { IsDomainExists } from "../common/pipes/is-domain-exists.pipe";
import { WorkingObjectSharingInterceptor } from "../../../pwa-shared/src/common/interceptors/working-object-sharing.interceptor";
import { CrudRulesEnrichmentInterceptor } from "../../../pwa-shared/src/common/interceptors/crud-rules-enrichment.interceptor";
import { CanRead, CanUpdate, CanDelete, WithCrudRules } from "../../../pwa-shared/src/common/decorators/access.decorators";
import { AllowAnonymous } from "../../../pwa-shared/src/modules/auth/decorators/allow-anon.decorator";

@Controller()
@UseInterceptors(GrpcAuthInterceptor, WorkingObjectSharingInterceptor)
export class PwaManagerController {
  constructor(private readonly coreService: PwaManagerCoreService) {}

  @GrpcMethod("PwaAppsManagerService", "CreateApp")
  @WithCrudRules()
  @UseInterceptors(CrudRulesEnrichmentInterceptor)
  async createApp(
    @Payload(IsDomainExists) data: CreateAppDto,
    @GrpcUser() user: UserPayload,
  ) {
    return this.coreService.createApp(data, user);
  }

  @GrpcMethod("PwaAppsManagerService", "FindOne")
  @CanRead(WorkingObjectType.PWA, "appId")
  @WithCrudRules()
  @UseInterceptors(CrudRulesEnrichmentInterceptor)
  async findOne(@Payload() data: { appId: string }) {
    return this.coreService.findOne(data.appId);
  }

  @GrpcMethod("PwaAppsManagerService", "GetStatuses")
  @AllowAnonymous()
  async getStatuses(@Payload() data: { ids: string[] }) {
    return this.coreService.getStatuses(data.ids);
  }

  @GrpcMethod("PwaAppsManagerService", "FindAll")
  @WithCrudRules()
  @UseInterceptors(CrudRulesEnrichmentInterceptor)
  async findAll(
    @Payload()
    data: { pagination: PaginationQueryDto; filters?: PwaAppFiltersQueryDto },
    @GrpcUser() user: UserPayload,
  ) {
    return this.coreService.getAllApps(data.pagination, data.filters, user);
  }

  @GrpcMethod("PwaAppsManagerService", "UpdateApp")
  @CanUpdate(WorkingObjectType.PWA, "id")
  @WithCrudRules()
  @UseInterceptors(CrudRulesEnrichmentInterceptor)
  async updateApp(@Payload() data: UpdateAppDto & { id: string }) {
    const { id, ...updateDto } = data;
    return this.coreService.updateApp(id, updateDto);
  }

  @GrpcMethod("PwaAppsManagerService", "DeleteApp")
  @CanDelete(WorkingObjectType.PWA, "id")
  async deleteApp(@Payload() data: { id: string }) {
    return this.coreService.deleteApp(data.id);
  }
}
