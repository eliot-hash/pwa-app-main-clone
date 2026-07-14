import { Controller, UseInterceptors } from "@nestjs/common";
import { GrpcMethod, Payload } from "@nestjs/microservices";
import { SplitCoreService } from "./split.core.service";
import { CreateSplitDto, UpdateSplitDto } from "../../../pwa-shared/src";
import { GrpcAuthInterceptor } from "../../../pwa-shared/src";
import { GrpcUser } from "../../../pwa-shared/src/modules/auth/decorators/grpc-user.decorator";
import { UserPayload } from "../../../pwa-shared/src/types/auth/dto/user-payload.dto";

@Controller()
@UseInterceptors(GrpcAuthInterceptor)
export class SplitController {
  constructor(private readonly service: SplitCoreService) {}

  @GrpcMethod("PwaSplitService", "Create")
  create(
    @Payload() dto: CreateSplitDto & { campaignId?: string; ownerId?: string },
    @GrpcUser() user: UserPayload,
  ) {
    return this.service.create(dto, user);
  }

  @GrpcMethod("PwaSplitService", "FindAll")
  findAll(
    @Payload() filter: { campaignId?: string; ownerId?: string },
    @GrpcUser() user: UserPayload,
  ) {
    return this.service.findAll(filter ?? {}, user);
  }

  @GrpcMethod("PwaSplitService", "FindOne")
  findOne(@Payload() dto: { id: string }) {
    return this.service.findOne(dto.id);
  }

  @GrpcMethod("PwaSplitService", "Update")
  update(@Payload() dto: UpdateSplitDto & { id: string }) {
    const { id, ...rest } = dto;
    return this.service.update(id, rest);
  }

  @GrpcMethod("PwaSplitService", "Remove")
  remove(@Payload() dto: { id: string }) {
    return this.service.remove(dto.id);
  }
}
