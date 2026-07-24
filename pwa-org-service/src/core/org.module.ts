import { Module } from "@nestjs/common";
import { APP_INTERCEPTOR } from "@nestjs/core";
import { ConfigModule } from "@nestjs/config";
import { OrganizationModule } from "../organization/organization.module";
import { RoleModule } from "../roles/role.module";
import { TeamModule } from "../team/team.module";
import { MemberModule } from "../member/member.module";
import { InviteModule } from "../invite/invite.module";
import { AuditInterceptor, AuditLogKafkaModule } from "../../../pwa-shared/src";

@Module({
  imports: [
    ConfigModule.forRoot(),
    AuditLogKafkaModule.register("pwa-org-service"),
    OrganizationModule,
    RoleModule,
    TeamModule,
    MemberModule,
    InviteModule,
  ],
  providers: [{ provide: APP_INTERCEPTOR, useClass: AuditInterceptor }],
})
export class OrgModule {}
