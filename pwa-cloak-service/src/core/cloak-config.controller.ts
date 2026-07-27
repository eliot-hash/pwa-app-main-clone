import { Controller, UseInterceptors } from "@nestjs/common";
import { GrpcMethod, Payload } from "@nestjs/microservices";
import { CloakConfigService } from "./cloak-config.service";
import {
  CreateCloakConfigDto,
  UpdateCloakConfigDto,
  GrpcAuthInterceptor,
  GrpcUser,
  UserPayload,
} from "@pwa/shared";

@Controller()
@UseInterceptors(GrpcAuthInterceptor)
export class CloakConfigController {
  constructor(private readonly service: CloakConfigService) {}

  @GrpcMethod("CloakConfigService", "Create")
  create(
    @Payload() dto: CreateCloakConfigDto & { ownerId?: string },
    @GrpcUser() user: UserPayload,
  ) {
    return this.service.create(dto, user);
  }

  @GrpcMethod("CloakConfigService", "FindAll")
  findAll(
    @Payload() filter: { orgId?: string; ownerId?: string },
    @GrpcUser() user: UserPayload,
  ) {
    return this.service.findAll(filter ?? {}, user);
  }

  @GrpcMethod("CloakConfigService", "FindOne")
  findOne(@Payload() dto: { id: string }) {
    return this.service.findOne(dto.id);
  }

  @GrpcMethod("CloakConfigService", "Update")
  update(@Payload() dto: UpdateCloakConfigDto & { id: string }) {
    const { id, ...rest } = dto;
    return this.service.update(id, rest);
  }

  @GrpcMethod("CloakConfigService", "Remove")
  remove(@Payload() dto: { id: string }) {
    return this.service.remove(dto.id);
  }
}
