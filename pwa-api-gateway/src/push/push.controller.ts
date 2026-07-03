import {
  Controller,
  Get,
  Post,
  Put,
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
  AssignPushConfigDto,
  ResourceType,
  ResourceAccessLevel,
} from "../../../pwa-shared/src";

interface PushServiceClient {
  GetPushConfig(data: any): Observable<any>;
  RegisterSubscriber(data: any): Observable<any>;
  UpdateSubscriberState(data: any): Observable<any>;
  TrackPushEvent(data: any): Observable<any>;
  TestBroadcast(data: any): Observable<any>;
  GetScenarios(data: any): Observable<any>;
  GetScenario(data: any): Observable<any>;
  CreateScenario(data: any, md?: any): Observable<any>;
  UpsertScenario(data: any, md?: any): Observable<any>;
  DeleteScenario(data: any): Observable<any>;
  AssignPushConfig(data: any): Observable<any>;
}

@ApiTags("Push")
@Controller("push")
export class PushController implements OnModuleInit {
  private svc!: PushServiceClient;

  constructor(@Inject("PUSH_SERVICE") private client: ClientGrpc) {}

  onModuleInit() {
    this.svc = this.client.getService<PushServiceClient>("PushService");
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
    return lastValueFrom(
      this.svc.RegisterSubscriber({ ...body, pwaAppId, clientIp }),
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
  @ApiOperation({ summary: "List all push scenarios" })
  getScenarios() {
    return lastValueFrom(this.svc.GetScenarios({}));
  }

  @Get("scenarios/:id")
  @UseGuards(JwtAuthGuard, PushAccessGuard)
  @RequireAccess(ResourceType.PUSHES, ResourceAccessLevel.Own)
  @ApiBearerAuth()
  getScenario(@Param("id") id: string) {
    return lastValueFrom(this.svc.GetScenario({ id }));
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
    const payload = JSON.parse(JSON.stringify({ ...dto, userId: user.id }));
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
    const payload = JSON.parse(JSON.stringify({ ...dto, id, userId: user.id }));
    return lastValueFrom(
      this.svc.UpsertScenario(payload, buildGrpcMetadata(req)),
    );
  }

  @Delete("scenarios/:id")
  @UseGuards(JwtAuthGuard, PushAccessGuard)
  @RequireAccess(ResourceType.PUSHES, ResourceAccessLevel.Own)
  @ApiBearerAuth()
  deleteScenario(@Param("id") id: string) {
    return lastValueFrom(this.svc.DeleteScenario({ id }));
  }

  @Put("apps/:pwaAppId/config")
  @UseGuards(JwtAuthGuard, PushAccessGuard)
  @RequireAccess(ResourceType.PUSHES, ResourceAccessLevel.Own)
  @ApiBearerAuth()
  @ApiOperation({ summary: "Select which push scenario a PWA uses (null clears it)" })
  assignPushConfig(
    @Param("pwaAppId") pwaAppId: string,
    @Body() body: { pushConfigId?: string | null },
  ) {
    return lastValueFrom(
      this.svc.AssignPushConfig({
        pwaAppId,
        pushConfigId: body?.pushConfigId ?? "",
      }),
    );
  }
}
