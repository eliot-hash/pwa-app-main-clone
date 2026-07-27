import { Controller, UseInterceptors } from "@nestjs/common";
import { GrpcMethod, Payload } from "@nestjs/microservices";
import { PushSplitService } from "./push-split.service";
import {
  CreatePushSplitDto,
  UpdatePushSplitDto,
  GrpcAuthInterceptor,
} from "../../../pwa-shared/src";
import { GrpcUser } from "../../../pwa-shared/src/modules/auth/decorators/grpc-user.decorator";
import { UserPayload } from "../../../pwa-shared/src/types/auth/dto/user-payload.dto";

@Controller()
@UseInterceptors(GrpcAuthInterceptor)
export class PushSplitController {
  constructor(private readonly service: PushSplitService) {}

  @GrpcMethod("PushSplitService", "Create")
  create(
    @Payload() dto: CreatePushSplitDto & { ownerId?: string },
    @GrpcUser() user: UserPayload,
  ) {
    return this.service.create(dto, user);
  }

  @GrpcMethod("PushSplitService", "FindAll")
  findAll(
    @Payload() filter: { orgId?: string; ownerId?: string },
    @GrpcUser() user: UserPayload,
  ) {
    return this.service.findAll(filter ?? {}, user);
  }

  @GrpcMethod("PushSplitService", "FindOne")
  findOne(@Payload() dto: { id: string }) {
    return this.service.findOne(dto.id);
  }

  @GrpcMethod("PushSplitService", "Update")
  update(@Payload() dto: UpdatePushSplitDto & { id: string }) {
    const { id, ...rest } = dto;
    return this.service.update(id, rest);
  }

  @GrpcMethod("PushSplitService", "Remove")
  remove(@Payload() dto: { id: string }) {
    return this.service.remove(dto.id);
  }
}
