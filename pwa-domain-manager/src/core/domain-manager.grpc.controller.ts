import { Controller, UseInterceptors } from "@nestjs/common";
import { GrpcMethod, Payload } from "@nestjs/microservices";
import { DomainManagerService } from "./domain-manager.service";
import {
  GrpcAuthInterceptor,
  ScopeType,
  UpdateDomainDto,
  PurchaseDomainDto,
  RenewDomainRequestDto,
  FindAllDomainsRequestDto,
  Audit,
} from "../../../pwa-shared/src";
import { ScopeInterceptor } from "../../../pwa-shared/src/common/interceptors/scope.interceptor";
import { AllowedScopes } from "../../../pwa-shared/src/common/decorators/check-scope.decorator";
import { UserPayload } from "../../../pwa-shared/src/types/auth/dto/user-payload.dto";
import { GrpcUser } from "../../../pwa-shared/src/modules/auth/decorators/grpc-user.decorator";

@Controller()
@UseInterceptors(GrpcAuthInterceptor, ScopeInterceptor)
export class DomainManagerGrpcController {
  constructor(private readonly service: DomainManagerService) {}

  @AllowedScopes(ScopeType.SYSTEM)
  @GrpcMethod("DomainService", "Create")
  @Audit({ action: "domain.create", entityType: "Domain" })
  async create(@Payload() data: any) {
    return this.service.create(data);
  }

  @GrpcMethod("DomainService", "PurchaseDomain")
  @Audit({ action: "domain.purchase", entityType: "Domain" })
  async purchaseDomain(
    @Payload() data: PurchaseDomainDto,
    @GrpcUser() user: UserPayload,
  ) {
    return this.service.purchaseDomain(data, user.id);
  }

  @GrpcMethod("DomainService", "CheckDomain")
  async checkDomain(@Payload() data: { hostname: string }) {
    return this.service.checkDomain(data.hostname);
  }

  @GrpcMethod("DomainService", "RenewDomain")
  @Audit({ action: "domain.renew", entityType: "Domain" })
  async renewDomain(@Payload() data: RenewDomainRequestDto) {
    return this.service.renewDomain(data);
  }

  @GrpcMethod("DomainService", "FindAll")
  async findAll(
    @Payload() { pagination, filters }: FindAllDomainsRequestDto,
    @GrpcUser() user: UserPayload,
  ) {
    return this.service.findAll(pagination, filters, user);
  }

  @GrpcMethod("DomainService", "FindOne")
  async findOne(
    @Payload() data: { id: string },
    @GrpcUser() user: UserPayload,
  ) {
    return this.service.findOne(data.id, user);
  }

  @AllowedScopes(ScopeType.SYSTEM)
  @GrpcMethod("DomainService", "Update")
  @Audit({ action: "domain.update", entityType: "Domain", entityIdFrom: "arg" })
  async update(@Payload() data: UpdateDomainDto) {
    return this.service.update(data.id, data);
  }

  @AllowedScopes(ScopeType.SYSTEM)
  @GrpcMethod("DomainService", "Remove")
  @Audit({ action: "domain.delete", entityType: "Domain", entityIdFrom: "arg" })
  async remove(@Payload() data: { id: string }) {
    return this.service.remove(data.id);
  }
}
