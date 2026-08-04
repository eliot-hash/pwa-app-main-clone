import { Controller, UseInterceptors } from "@nestjs/common";
import { GrpcMethod, Payload } from "@nestjs/microservices";
import { PwaManagerCoreService } from "./pwa-manager.core.service";
import { AiPwaDraftService } from "../ai/ai-pwa-draft.service";
import {
  CreateAppDto,
  UpdateAppDto,
  GrpcAuthInterceptor,
  PaginationQueryDto,
  PwaAppFiltersQueryDto,
  ResourceType,
  ResourceAccessLevel,
  Audit,
} from "../../../pwa-shared/src";
import { UserPayload } from "../../../pwa-shared/src/types/auth/dto/user-payload.dto";
import { GrpcUser } from "../../../pwa-shared/src/modules/auth/decorators/grpc-user.decorator";
import { IsDomainExists } from "../common/pipes/is-domain-exists.pipe";
import { AccessInterceptor } from "../../../pwa-shared/src/common/interceptors/access.interceptor";
import { RequireAccess } from "../../../pwa-shared/src/common/decorators/access.decorator";
import { AllowAnonymous } from "../../../pwa-shared/src/modules/auth/decorators/allow-anon.decorator";

@Controller()
@UseInterceptors(GrpcAuthInterceptor, AccessInterceptor)
export class PwaManagerController {
  constructor(
    private readonly coreService: PwaManagerCoreService,
    private readonly aiDraft: AiPwaDraftService,
  ) {}

  // "AI Create PWA": банер (bytes) + мінімальний ввід → зібрана чернетка лістингу
  // (НЕ персист). Фронт показує її на рев'ю, після чого йде звичайний CreateApp.
  @GrpcMethod("PwaAppsManagerService", "DraftAppFromImage")
  async draftAppFromImage(
    @Payload()
    data: {
      banner: Buffer | Uint8Array;
      mimeType: string;
      domainId: string;
      destinationUrl?: string;
      lang?: string;
      pushScenarioId?: string;
      cloakConfigId?: string;
    },
    @GrpcUser() user: UserPayload,
  ) {
    return this.aiDraft.draftFromImage(data, user);
  }

  @GrpcMethod("PwaAppsManagerService", "CreateApp")
  @Audit({ action: "pwa-app.create", entityType: "PwaApp" })
  async createApp(
    @Payload(IsDomainExists) data: CreateAppDto,
    @GrpcUser() user: UserPayload,
  ) {
    return this.coreService.createApp(data, user);
  }

  @GrpcMethod("PwaAppsManagerService", "CloneApp")
  @RequireAccess(ResourceType.PWA, ResourceAccessLevel.Own)
  @Audit({
    action: "pwa-app.clone",
    entityType: "PwaApp",
    entityIdFrom: "arg",
  })
  async cloneApp(
    @Payload() data: { id: string; domainId: string; name?: string },
    @GrpcUser() user: UserPayload,
  ) {
    return this.coreService.cloneApp(data, user);
  }

  @GrpcMethod("PwaAppsManagerService", "FindOne")
  @RequireAccess(ResourceType.PWA, ResourceAccessLevel.Own)
  async findOne(@Payload() data: { appId: string }) {
    return this.coreService.findOne(data.appId);
  }

  @GrpcMethod("PwaAppsManagerService", "GetStatuses")
  @AllowAnonymous()
  async getStatuses(@Payload() data: { ids: string[] }) {
    return this.coreService.getStatuses(data.ids);
  }

  @GrpcMethod("PwaAppsManagerService", "FindAll")
  async findAll(
    @Payload()
    data: { pagination: PaginationQueryDto; filters?: PwaAppFiltersQueryDto },
    @GrpcUser() user: UserPayload,
  ) {
    return this.coreService.getAllApps(data.pagination, data.filters, user);
  }

  @GrpcMethod("PwaAppsManagerService", "UpdateApp")
  @RequireAccess(ResourceType.PWA, ResourceAccessLevel.Own)
  @Audit({
    action: "pwa-app.update",
    entityType: "PwaApp",
    entityIdFrom: "arg",
  })
  async updateApp(
    @Payload() data: UpdateAppDto & { id: string },
    @GrpcUser() user: UserPayload,
  ) {
    const { id, ...updateDto } = data;
    return this.coreService.updateApp(id, updateDto, user);
  }

  @GrpcMethod("PwaAppsManagerService", "DeleteApp")
  @RequireAccess(ResourceType.PWA, ResourceAccessLevel.Own)
  @Audit({
    action: "pwa-app.delete",
    entityType: "PwaApp",
    entityIdFrom: "arg",
  })
  async deleteApp(@Payload() data: { id: string }) {
    return this.coreService.deleteApp(data.id);
  }
}
