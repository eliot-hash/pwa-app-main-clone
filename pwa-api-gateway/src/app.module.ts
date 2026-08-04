import { MiddlewareConsumer, Module, NestModule } from '@nestjs/common'
import { ClientsModule } from '@nestjs/microservices'
import { JwtAuthGuard } from './common/jwt-auth.guard'
import { BillingAccessGuard } from './common/billing-access.guard'
import { PushAccessGuard } from './common/push-access.guard'
import {
  appsManager,
  authClient,
  orgClient,
  eventHandlerClient,
  pixelTokenManager,
  pwaSplitManager,
  pwaTemplatesManager,
  pwaBonusManager,
  domainManager,
  cloakConfigClient,
  telegramClient,
  pushClient,
  analyticsClient,
  billingClient,
  assetsClient,
} from './common/grpc.factory'
import { CloakConfigHttpController } from './cloak/cloak-config.http.controller'
import { CloakConfigGrpcClient } from './cloak/cloak-config.grpc.client'
import { AuthHttpController } from './auth/auth.http.controller'
import { AuthGrpcClient } from './auth/auth.grpc.client'
import { ClientIpMiddleware } from './common/middlewares/client-ip.middleware'
import { EventHandlerHttpController } from './event-handler/event-handler.http.controller'
import { EventHandlerGrpcClient } from './event-handler/event-handler.grpc.client'
import { PwaManagerHttpController } from './pwa-manager/apps-manager/pwa-manager.http.controller'
import { PwaManagerGrpcClient } from './pwa-manager/apps-manager/pwa-manager.grpc.client'
import { PixelTokenHttpController } from './pwa-manager/pixel-token-manager/pixel-token.http.controller'
import { PixelTokenGrpcClient } from './pwa-manager/pixel-token-manager/pixel-token.grpc.client'
import { SplitHttpController } from './pwa-manager/split-manager/split.http.controller'
import { SplitGrpcClient } from './pwa-manager/split-manager/split.grpc.client'
import { TemplatesHttpController } from './pwa-manager/templates-manager/templates.http.controller'
import { TemplatesGrpcClient } from './pwa-manager/templates-manager/templates.grpc.client'
import { BonusPresetHttpController } from './pwa-manager/bonus-preset/bonus-preset.http.controller'
import { BonusPresetGrpcClient } from './pwa-manager/bonus-preset/bonus-preset.grpc.client'
import { OrganizationGrpcClient } from './org/organization/organization.grpc.client'
import { OrganizationHttpController } from './org/organization/organization.http.controller'
import { MemberGrpcClient } from './org/member/member.grpc.client'
import { MemberHttpController } from './org/member/member.http.controller'
import { RoleGrpcClient } from './org/roles/role.grpc.client'
import { RoleHttpController } from './org/roles/role.http.controller'
import { TeamHttpController } from './org/team/team.http.controller'
import { TeamGrpcClient } from './org/team/team.grpc.client'
import { InviteHttpController } from './org/invite/invite.http.controller'
import { InviteGrpcClient } from './org/invite/invite.grpc.client'
import { DomainHttpController } from './domain-manager/domain-manager.http.controller'
import { DomainGrpcClient } from './domain-manager/domain-manager.grpc.client'
import { TelegramHttpController } from './telegram/telegram.http.controller'
import { TelegramGrpcClient } from './telegram/telegram.grpc.client'
import { PushController } from './push/push.controller'
import { AnalyticsGrpcClient } from './analytics/analytics.grpc.client'
import { AnalyticsHttpController } from './analytics/analytics.http.controller'
import { BillingGrpcClient } from './billing/billing.grpc.client'
import { BillingHttpController } from './billing/billing.http.controller'
import { BillingWebhookController } from './billing/billing.webhook.controller'
import { AssetsGrpcClient } from './assets/assets.grpc.client'
import { DebugConsoleModule } from './debug-console/debug-console.module'

// Staging-only browser-console sink over WS; PWA_WS_DEBUG comes from GH secrets
// and must stay off in prod.
const wsDebugEnabled = process.env.PWA_WS_DEBUG === 'true'

@Module({
  imports: [
    ...(wsDebugEnabled ? [DebugConsoleModule] : []),
    ClientsModule.register([
      authClient,
      eventHandlerClient,
      appsManager,
      pixelTokenManager,
      pwaSplitManager,
      pwaTemplatesManager,
      pwaBonusManager,
      orgClient,
      domainManager,
      cloakConfigClient,
      telegramClient,
      pushClient,
      analyticsClient,
      billingClient,
      assetsClient,
    ]),
  ],
  controllers: [
    AuthHttpController,
    EventHandlerHttpController,
    PwaManagerHttpController,
    PixelTokenHttpController,
    SplitHttpController,
    TemplatesHttpController,
    BonusPresetHttpController,
    MemberHttpController,
    OrganizationHttpController,
    RoleHttpController,
    TeamHttpController,
    InviteHttpController,
    DomainHttpController,
    CloakConfigHttpController,
    TelegramHttpController,
    PushController,
    AnalyticsHttpController,
    BillingHttpController,
    BillingWebhookController,
  ],
  providers: [
    JwtAuthGuard,
    BillingAccessGuard,
    PushAccessGuard,
    AuthGrpcClient,
    EventHandlerGrpcClient,
    PwaManagerGrpcClient,
    PixelTokenGrpcClient,
    SplitGrpcClient,
    TemplatesGrpcClient,
    BonusPresetGrpcClient,
    OrganizationGrpcClient,
    MemberGrpcClient,
    RoleGrpcClient,
    TeamGrpcClient,
    InviteGrpcClient,
    DomainGrpcClient,
    CloakConfigGrpcClient,
    TelegramGrpcClient,
    AnalyticsGrpcClient,
    BillingGrpcClient,
    AssetsGrpcClient,
  ],
})
export class AppModule implements NestModule {
  configure(consumer: MiddlewareConsumer) {
    consumer.apply(ClientIpMiddleware).forRoutes('api/pwa')
  }
}
