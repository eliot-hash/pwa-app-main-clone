import { Controller, UseInterceptors } from "@nestjs/common";
import { GrpcMethod, Payload } from "@nestjs/microservices";
import { BonusPresetService } from "./bonus-preset.service";
import {
  Audit,
  CreateBonusPresetDto,
  UpdateBonusPresetDto,
  GrpcAuthInterceptor,
  ResourceAccessLevel,
  ResourceType,
} from "../../../pwa-shared/src";
import { UserPayload } from "../../../pwa-shared/src/types/auth/dto/user-payload.dto";
import { GrpcUser } from "../../../pwa-shared/src/modules/auth/decorators/grpc-user.decorator";
import { AccessInterceptor } from "../../../pwa-shared/src/common/interceptors/access.interceptor";
import { RequireAccess } from "../../../pwa-shared/src/common/decorators/access.decorator";

@Controller()
@UseInterceptors(GrpcAuthInterceptor, AccessInterceptor)
export class BonusPresetController {
  constructor(private readonly service: BonusPresetService) {}

  private parseJsonFields<T extends { config?: unknown; contents?: any[] }>(
    dto: T,
  ): T {
    const parsed: any = { ...dto };
    if (typeof parsed.config === "string") {
      parsed.config = parsed.config ? JSON.parse(parsed.config) : undefined;
    }
    if (Array.isArray(parsed.contents)) {
      parsed.contents = parsed.contents.map((c: any) => ({
        ...c,
        bonus:
          typeof c?.bonus === "string"
            ? c.bonus
              ? JSON.parse(c.bonus)
              : undefined
            : c?.bonus,
      }));
    }
    return parsed;
  }

  // proto3 gives map/repeated fields no presence, so an omitted assetSlots
  // arrives as {} and an omitted contents as [] — on a partial update that
  // means "not sent", never "clear it".
  private dropAbsentCollections(
    dto: UpdateBonusPresetDto,
  ): UpdateBonusPresetDto {
    return {
      ...dto,
      ...(dto.assetSlots &&
        !Object.keys(dto.assetSlots).length && { assetSlots: undefined }),
      ...(Array.isArray(dto.contents) &&
        !dto.contents.length && { contents: undefined }),
    };
  }

  @GrpcMethod("BonusPresetService", "Create")
  @RequireAccess(ResourceType.PWA, ResourceAccessLevel.Own)
  @Audit({ action: "bonus-preset.create", entityType: "BonusPreset" })
  create(@Payload() dto: CreateBonusPresetDto, @GrpcUser() user: UserPayload) {
    return this.service.create(this.parseJsonFields(dto), user);
  }

  @GrpcMethod("BonusPresetService", "FindAll")
  findAll(
    @Payload() filter: { orgId?: string; ownerId?: string },
    @GrpcUser() user: UserPayload,
  ) {
    return this.service.findAll(filter ?? {}, user);
  }

  @GrpcMethod("BonusPresetService", "FindCatalog")
  @RequireAccess(ResourceType.PWA, ResourceAccessLevel.Own)
  findCatalog() {
    return this.service.findCatalog();
  }

  @GrpcMethod("BonusPresetService", "FindOne")
  @RequireAccess(ResourceType.PWA, ResourceAccessLevel.Own)
  findOne(@Payload() dto: { id: string }, @GrpcUser() user: UserPayload) {
    return this.service.findOne(dto.id, user);
  }

  @GrpcMethod("BonusPresetService", "Update")
  @RequireAccess(ResourceType.PWA, ResourceAccessLevel.Own)
  @Audit({
    action: "bonus-preset.update",
    entityType: "BonusPreset",
    entityIdFrom: "arg",
  })
  update(
    @Payload() dto: UpdateBonusPresetDto & { id: string },
    @GrpcUser() user: UserPayload,
  ) {
    const { id, ...rest } = dto;
    return this.service.update(
      id,
      this.dropAbsentCollections(this.parseJsonFields(rest)),
      user,
    );
  }

  @GrpcMethod("BonusPresetService", "Remove")
  @RequireAccess(ResourceType.PWA, ResourceAccessLevel.Own)
  @Audit({
    action: "bonus-preset.delete",
    entityType: "BonusPreset",
    entityIdFrom: "arg",
  })
  remove(@Payload() dto: { id: string }, @GrpcUser() user: UserPayload) {
    return this.service.remove(dto.id, user);
  }

  @GrpcMethod("BonusPresetService", "Duplicate")
  @RequireAccess(ResourceType.PWA, ResourceAccessLevel.Own)
  @Audit({ action: "bonus-preset.duplicate", entityType: "BonusPreset" })
  duplicate(@Payload() dto: { id: string }, @GrpcUser() user: UserPayload) {
    return this.service.duplicate(dto.id, user);
  }

  @GrpcMethod("BonusPresetService", "CountBoundApps")
  @RequireAccess(ResourceType.PWA, ResourceAccessLevel.Own)
  countBoundApps(
    @Payload() dto: { id: string },
    @GrpcUser() user: UserPayload,
  ) {
    return this.service.countBoundApps(dto.id, user);
  }
}
