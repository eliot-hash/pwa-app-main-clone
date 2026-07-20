import { Controller, UseInterceptors } from "@nestjs/common";
import { GrpcMethod, Payload } from "@nestjs/microservices";
import { TemplatesCoreService } from "./templates.core.service";
import {
  Audit,
  CreatePwaFromTemplateDto,
  CreateTemplateDto,
  CreateTemplateFromPwaDto,
  GrpcAuthInterceptor,
  ResourceAccessLevel,
  ResourceType,
  TemplatesFiltersQueryDto,
  UpdateTemplateDto,
} from "../../../pwa-shared/src";
import { UserPayload } from "../../../pwa-shared/src/types/auth/dto/user-payload.dto";
import { GrpcUser } from "../../../pwa-shared/src/modules/auth/decorators/grpc-user.decorator";
import { AccessInterceptor } from "../../../pwa-shared/src/common/interceptors/access.interceptor";
import { RequireAccess } from "../../../pwa-shared/src/common/decorators/access.decorator";

@Controller()
@UseInterceptors(GrpcAuthInterceptor, AccessInterceptor)
export class TemplatesController {
  constructor(private readonly service: TemplatesCoreService) {}

  @GrpcMethod("PwaTemplatesService", "Create")
  @RequireAccess(ResourceType.TEMPLATES, ResourceAccessLevel.Own)
  @Audit({ action: "pwa-template.create", entityType: "PwaTemplate" })
  create(@Payload() dto: CreateTemplateDto, @GrpcUser() user: UserPayload) {
    return this.service.create(dto, user);
  }

  @GrpcMethod("PwaTemplatesService", "FindAll")
  findAll(
    @Payload() filters: TemplatesFiltersQueryDto,
    @GrpcUser() user: UserPayload,
  ) {
    return this.service.findAll(filters ?? {}, user);
  }

  @GrpcMethod("PwaTemplatesService", "FindOne")
  @RequireAccess(ResourceType.TEMPLATES, ResourceAccessLevel.Own)
  findOne(@Payload() dto: { id: string }, @GrpcUser() user: UserPayload) {
    return this.service.findOne(dto.id, user);
  }

  @GrpcMethod("PwaTemplatesService", "Update")
  @RequireAccess(ResourceType.TEMPLATES, ResourceAccessLevel.Own)
  @Audit({
    action: "pwa-template.update",
    entityType: "PwaTemplate",
    entityIdFrom: "arg",
  })
  update(
    @Payload() dto: UpdateTemplateDto & { id: string },
    @GrpcUser() user: UserPayload,
  ) {
    const { id, ...rest } = dto;
    return this.service.update(id, rest, user);
  }

  @GrpcMethod("PwaTemplatesService", "Remove")
  @RequireAccess(ResourceType.TEMPLATES, ResourceAccessLevel.Own)
  @Audit({
    action: "pwa-template.delete",
    entityType: "PwaTemplate",
    entityIdFrom: "arg",
  })
  remove(@Payload() dto: { id: string }, @GrpcUser() user: UserPayload) {
    return this.service.remove(dto.id, user);
  }

  @GrpcMethod("PwaTemplatesService", "CreateFromPwa")
  @RequireAccess(ResourceType.TEMPLATES, ResourceAccessLevel.Own)
  @Audit({ action: "pwa-template.create-from-pwa", entityType: "PwaTemplate" })
  createFromPwa(
    @Payload() dto: CreateTemplateFromPwaDto,
    @GrpcUser() user: UserPayload,
  ) {
    return this.service.createFromPwa(dto, user);
  }

  @GrpcMethod("PwaTemplatesService", "CreatePwaFromTemplate")
  @RequireAccess(ResourceType.TEMPLATES, ResourceAccessLevel.Own)
  @Audit({ action: "pwa-app.create-from-template", entityType: "PwaApp" })
  createPwaFromTemplate(
    @Payload() dto: CreatePwaFromTemplateDto,
    @GrpcUser() user: UserPayload,
  ) {
    return this.service.createPwaFromTemplate(dto, user);
  }
}
