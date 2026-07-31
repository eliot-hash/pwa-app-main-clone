import {
  Controller,
  Get,
  Post,
  Put,
  Patch,
  Delete,
  Body,
  Param,
  UseGuards,
  Inject,
  OnModuleInit,
  Req,
} from "@nestjs/common";
import { ApiTags, ApiOperation, ApiBearerAuth } from "@nestjs/swagger";
import { ClientGrpc } from "@nestjs/microservices";
import { Observable, lastValueFrom } from "rxjs";
import { JwtAuthGuard } from "../common/jwt-auth.guard";
import { PushAccessGuard } from "../common/push-access.guard";
import { GrpcUser } from "../../../pwa-shared/src/modules/auth/decorators/grpc-user.decorator";
import { UserPayload } from "../../../pwa-shared/src/types/auth/dto/user-payload.dto";
import { RequireAccess } from "../../../pwa-shared/src/common/decorators/access.decorator";
import { buildGrpcMetadata } from "../common/jwt-to-metadata";
import {
  RegisterSubscriberDto,
  TestBroadcastDto,
  TrackPushEventDto,
  CreateScenarioSetDto,
  UpsertScenarioDto,
  ResourceType,
  ResourceAccessLevel,
  ScopeType,
  resolveScopeContext,
  SerializedScope,
} from "../../../pwa-shared/src";

interface PushServiceClient {
  GetPushConfig(data: any): Observable<any>;
  RegisterSubscriber(data: any): Observable<any>;
  UpdateSubscriberState(data: any): Observable<any>;
  UpdateSubscriberLocale(data: any): Observable<any>;
  TrackPushEvent(data: any): Observable<any>;
  TestBroadcast(data: any): Observable<any>;
  GetScenarios(data: any): Observable<any>;
  GetScenarioStats(data: any): Observable<any>;
  GetScenario(data: any): Observable<any>;
  CreateScenario(data: any, md?: any): Observable<any>;
  UpsertScenario(data: any, md?: any): Observable<any>;
  DeleteScenario(data: any): Observable<any>;
}

@ApiTags("Push")
@Controller("push")
export class PushController implements OnModuleInit {
  private svc!: PushServiceClient;

  constructor(@Inject("PUSH_SERVICE") private client: ClientGrpc) {}

  onModuleInit() {
    this.svc = this.client.getService<PushServiceClient>("PushService");
  }

  private pushScope(user: UserPayload): SerializedScope {
    const ctx = resolveScopeContext(user, ResourceType.PUSHES);
    return {
      level: ctx.level,
      orgId: ctx.orgId,
      teamId: ctx.teamId,
      ownerId: ctx.ownerId,
    };
  }

  private createOwnership(user: UserPayload): {
    orgId: string | null;
    teamId: string | null;
  } {
    if (user.scope === ScopeType.SYSTEM) {
      return { orgId: null, teamId: null };
    }
    return {
      orgId: user.orgId ?? user.contextId ?? null,
      teamId: user.scope === ScopeType.TEAM ? (user.contextId ?? null) : null,
    };
  }

  @Get("config/:pwaAppId")
  @ApiOperation({ summary: "Get VAPID public key (public)" })
  getPushConfig(@Param("pwaAppId") pwaAppId: string) {
    return lastValueFrom(this.svc.GetPushConfig({ pwaAppId }));
  }

  @Post("subscribe/:pwaAppId")
  @ApiOperation({ summary: "Register Web Push subscription (public)" })
  registerSubscription(
    @Param("pwaAppId") pwaAppId: string,
    @Body() body: RegisterSubscriberDto,
    @Req() req: any,
  ) {
    const clientIp =
      (req.headers["x-forwarded-for"] as string)?.split(",")[0]?.trim() ||
      req.ip ||
      "";
    // Bind the subscriber's language from the device. The client should send
    // navigator.language as body.lang; if it doesn't, fall back to the browser's
    // Accept-Language header (same device-language source) so pushes still get
    // localized. push-service normalizes pt-BR → pt when picking a translation.
    const acceptLang = (req.headers["accept-language"] as string) || "";
    const lang =
      body.lang || acceptLang.split(",")[0]?.split(";")[0]?.trim() || undefined;
    return lastValueFrom(
      this.svc.RegisterSubscriber({ ...body, pwaAppId, clientIp, lang }),
    );
  }

  @Patch("locale")
  @ApiOperation({
    summary:
      "Update a subscriber's push localization (public). Called by the active-session subscriber when the device language changed; falls back to Accept-Language.",
  })
  updateLocale(
    @Body() body: { endpoint: string; lang?: string },
    @Req() req: any,
  ) {
    const acceptLang = (req.headers["accept-language"] as string) || "";
    const lang =
      body.lang || acceptLang.split(",")[0]?.split(";")[0]?.trim() || "";
    return lastValueFrom(
      this.svc.UpdateSubscriberLocale({ endpoint: body.endpoint, lang }),
    );
  }

  @Post("track")
  @ApiOperation({
    summary: "Track push event: opened / clicked / converted (public)",
  })
  trackEvent(@Body() body: TrackPushEventDto) {
    return lastValueFrom(this.svc.TrackPushEvent(body));
  }

  @Post("test/:pwaAppId")
  @ApiOperation({ summary: "Send test push to all subscribers" })
  testBroadcast(
    @Param("pwaAppId") pwaAppId: string,
    @Body() body: TestBroadcastDto,
  ) {
    return lastValueFrom(this.svc.TestBroadcast({ ...body, pwaAppId }));
  }

  @Get("scenarios")
  @UseGuards(JwtAuthGuard, PushAccessGuard)
  @RequireAccess(ResourceType.PUSHES, ResourceAccessLevel.Own)
  @ApiBearerAuth()
  @ApiOperation({ summary: "List push scenarios the caller's level allows" })
  getScenarios(@GrpcUser() user: UserPayload) {
    return lastValueFrom(
      this.svc.GetScenarios({ scope: this.pushScope(user) }),
    );
  }

  // Declared before scenarios/:id so "stats" is not captured as an :id param.
  @Get("scenarios/stats")
  @UseGuards(JwtAuthGuard, PushAccessGuard)
  @RequireAccess(ResourceType.PUSHES, ResourceAccessLevel.Own)
  @ApiBearerAuth()
  @ApiOperation({
    summary: "Per-scenario delivery stats the caller's level allows",
  })
  getScenarioStats(@GrpcUser() user: UserPayload) {
    return lastValueFrom(
      this.svc.GetScenarioStats({ scope: this.pushScope(user) }),
    );
  }

  @Get("scenarios/:id")
  @UseGuards(JwtAuthGuard, PushAccessGuard)
  @RequireAccess(ResourceType.PUSHES, ResourceAccessLevel.Own)
  @ApiBearerAuth()
  getScenario(@Param("id") id: string, @GrpcUser() user: UserPayload) {
    return lastValueFrom(
      this.svc.GetScenario({ id, scope: this.pushScope(user) }),
    );
  }

  @Post("scenarios")
  @UseGuards(JwtAuthGuard, PushAccessGuard)
  @RequireAccess(ResourceType.PUSHES, ResourceAccessLevel.Own)
  @ApiBearerAuth()
  @ApiOperation({ summary: "Create push scenario set" })
  createScenario(
    @Body() dto: CreateScenarioSetDto,
    @GrpcUser() user: UserPayload,
    @Req() req: any,
  ) {
    const { orgId, teamId } = this.createOwnership(user);
    const payload = JSON.parse(
      JSON.stringify({ ...dto, userId: user.id, orgId, teamId }),
    );
    return lastValueFrom(
      this.svc.CreateScenario(payload, buildGrpcMetadata(req)),
    );
  }

  @Put("scenarios/:id")
  @UseGuards(JwtAuthGuard, PushAccessGuard)
  @RequireAccess(ResourceType.PUSHES, ResourceAccessLevel.Own)
  @ApiBearerAuth()
  @ApiOperation({
    summary:
      "Save full scenario config (metadata + all slots + rules). Frontend manages structure locally.",
  })
  upsertScenario(
    @Param("id") id: string,
    @Body() dto: UpsertScenarioDto,
    @GrpcUser() user: UserPayload,
    @Req() req: any,
  ) {
    const payload = JSON.parse(
      JSON.stringify({
        ...dto,
        id,
        userId: user.id,
        scope: this.pushScope(user),
      }),
    );
    return lastValueFrom(
      this.svc.UpsertScenario(payload, buildGrpcMetadata(req)),
    );
  }

  @Delete("scenarios/:id")
  @UseGuards(JwtAuthGuard, PushAccessGuard)
  @RequireAccess(ResourceType.PUSHES, ResourceAccessLevel.Own)
  @ApiBearerAuth()
  deleteScenario(@Param("id") id: string, @GrpcUser() user: UserPayload) {
    return lastValueFrom(
      this.svc.DeleteScenario({ id, scope: this.pushScope(user) }),
    );
  }
}
