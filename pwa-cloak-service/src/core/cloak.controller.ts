import { Controller, UseInterceptors } from "@nestjs/common";
import { GrpcMethod, Payload } from "@nestjs/microservices";
import { CloakService } from "./cloak.service";
import { GrpcAuthInterceptor, GrpcUser, UserPayload, Audit } from "@pwa/shared";

@Controller()
@UseInterceptors(GrpcAuthInterceptor)
export class CloakController {
  constructor(private readonly cloakService: CloakService) {}

  @GrpcMethod("CloakService", "ResolveCloak")
  async resolveCloak(@Payload() data: any) {
    return this.cloakService.resolveCloak(data);
  }

  @GrpcMethod("CloakService", "CreateCloak")
  @Audit({ action: "cloak.create", entityType: "Cloak" })
  async createCloak(@Payload() data: any, @GrpcUser() user: UserPayload) {
    return this.cloakService.createCloak(data, user);
  }

  @GrpcMethod("CloakService", "UpdateCloak")
  @Audit({ action: "cloak.update", entityType: "Cloak", entityIdFrom: "arg" })
  async updateCloak(@Payload() data: any, @GrpcUser() user: UserPayload) {
    return this.cloakService.updateCloak(data, user);
  }

  @GrpcMethod("CloakService", "FindOne")
  async findOne(@Payload() data: any) {
    return this.cloakService.findOne(data);
  }

  @GrpcMethod("CloakService", "FindAll")
  async findAll(@Payload() data: any, @GrpcUser() user: UserPayload) {
    return this.cloakService.findAll(data, user);
  }

  @GrpcMethod("CloakService", "DeleteCloak")
  @Audit({ action: "cloak.delete", entityType: "Cloak", entityIdFrom: "arg" })
  async deleteCloak(@Payload() data: any) {
    return this.cloakService.deleteCloak(data);
  }
}
