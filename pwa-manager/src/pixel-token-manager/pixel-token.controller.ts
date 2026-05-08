import { Controller, UseInterceptors } from "@nestjs/common";
import { GrpcMethod, Payload } from "@nestjs/microservices";
import { PixelTokenService } from "./pixel-token.core.service";
import {
  CreatePixelTokenDto,
  PaginationQueryDto,
  PixelTokenFiltersQueryDto,
  ScopeType,
  UpdatePixelTokenDto,
} from "../../../pwa-shared/src";
import { GrpcAuthInterceptor } from "../../../pwa-shared/src";
import { GrpcUser } from "../../../pwa-shared/src/modules/auth/decorators/grpc-user.decorator";
import { IsPixelTokenUnique } from "../common/pipes/is-pixel-token-unique.pipe";
import { IsPixelTokenExistsInterceptor } from "../common/interceptors/is-pxiel-token-exists.interceptor";
import { UserPayload } from "../../../pwa-shared/src/types/auth/dto/user-payload.dto";
import { GrpcPagination } from "../../../pwa-shared/src/common/decorators/pagination.decorator";
import { GrpcFilters } from "../../../pwa-shared/src/common/decorators/filters.decorator";
import { WorkingObjectSharingInterceptor } from "../../../pwa-shared/src/common/interceptors/working-object-sharing.interceptor";
import { CanRead, CanUpdate, CanDelete } from "../../../pwa-shared/src/common/decorators/access.decorators";
import { WorkingObjectType } from "../../../pwa-shared/src";

@Controller()
@UseInterceptors(GrpcAuthInterceptor, WorkingObjectSharingInterceptor)
export class PixelTokenController {
  constructor(private readonly service: PixelTokenService) {}

  @GrpcMethod("PixelTokenService", "Create")
  async create(
    @Payload(IsPixelTokenUnique) dto: CreatePixelTokenDto,
    @GrpcUser() user: UserPayload,
  ) {
    return this.service.create(dto, user);
  }

  @GrpcMethod("PixelTokenService", "FindAll")
  async findAll(
    @GrpcPagination() pagination: PaginationQueryDto,
    @GrpcFilters() filters: PixelTokenFiltersQueryDto,
    @GrpcUser() user: UserPayload,
  ) {
    return this.service.findAll(pagination, filters, user);
  }

  @UseInterceptors(IsPixelTokenExistsInterceptor)
  @CanRead(WorkingObjectType.PIXEL_TOKEN, "id")
  @GrpcMethod("PixelTokenService", "FindOne")
  async findOne(@Payload() dto: { id: string }) {
    return this.service.findOne(dto.id);
  }

  @UseInterceptors(IsPixelTokenExistsInterceptor)
  @CanUpdate(WorkingObjectType.PIXEL_TOKEN, "id")
  @GrpcMethod("PixelTokenService", "Update")
  async update(@Payload(IsPixelTokenUnique) dto: UpdatePixelTokenDto) {
    return this.service.update(dto);
  }

  @UseInterceptors(IsPixelTokenExistsInterceptor)
  @CanDelete(WorkingObjectType.PIXEL_TOKEN, "id")
  @GrpcMethod("PixelTokenService", "Remove")
  async remove(@Payload() dto: { id: string }) {
    return this.service.remove(dto.id);
  }
}
