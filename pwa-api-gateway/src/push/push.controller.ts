import {
  Controller, Get, Post, Put, Delete, Body, Param, Query,
  UseGuards, Inject, OnModuleInit, Req, ForbiddenException,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth } from '@nestjs/swagger';
import { ClientGrpc } from '@nestjs/microservices';
import { Observable, lastValueFrom } from 'rxjs';
import { JwtAuthGuard } from '../common/jwt-auth.guard';
import { GrpcUser } from '../../../pwa-shared/src/modules/auth/decorators/grpc-user.decorator';
import { UserPayload } from '../../../pwa-shared/src/types/auth/dto/user-payload.dto';
import { buildGrpcMetadata } from '../common/jwt-to-metadata';
import {
  RegisterSubscriberDto,
  TestBroadcastDto,
  TrackPushEventDto,
  CreateScenarioSetDto,
  UpsertScenarioDto,
  ScopeType,
  ResourceAccessLevel,
  RESOURCE_ACCESS_WEIGHT,
  PushScenarioScopeType,
} from '../../../pwa-shared/src';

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
}

@ApiTags('Push')
@Controller('push')
export class PushController implements OnModuleInit {
  private svc!: PushServiceClient;

  constructor(
    @Inject('PUSH_SERVICE') private client: ClientGrpc,
  ) {}

  onModuleInit() {
    this.svc = this.client.getService<PushServiceClient>('PushService');
  }

  /**
   * Gates scenario endpoints by the user's pushes access level.
   *
   * - SYSTEM and CAMPAIGN implicitly hold Organization on every resource and
   *   are always allowed.
   * - Every scenario endpoint requires at least Own (pushesAccess !== None).
   * - Writing a "global" scenario additionally requires Organization.
   */
  private assertPushAccess(user: UserPayload, requireOrganization: boolean) {
    if (user.scope === ScopeType.SYSTEM || user.scope === ScopeType.CAMPAIGN) {
      return;
    }

    const level = user.access?.pushesAccess ?? ResourceAccessLevel.None;
    const required = requireOrganization
      ? ResourceAccessLevel.Organization
      : ResourceAccessLevel.Own;

    if (RESOURCE_ACCESS_WEIGHT[level] < RESOURCE_ACCESS_WEIGHT[required]) {
      throw new ForbiddenException(
        `Access denied. Required pushes >= ${required}. You have: ${level}`,
      );
    }
  }

  private async isGlobalScenario(id: string): Promise<boolean> {
    try {
      const existing = await lastValueFrom(this.svc.GetScenario({ id }));
      return existing?.scopeType === PushScenarioScopeType.GLOBAL;
    } catch {
      // Scenario does not exist yet (e.g. upsert creating a new set): there is
      // no existing global config to protect.
      return false;
    }
  }


  @Get('config/:pwaAppId')
  @ApiOperation({ summary: 'Get VAPID public key (public)' })
  getPushConfig(@Param('pwaAppId') pwaAppId: string) {
    return lastValueFrom(this.svc.GetPushConfig({ pwaAppId }));
  }

  @Post('subscribe/:pwaAppId')
  @ApiOperation({ summary: 'Register Web Push subscription (public)' })
  registerSubscription(@Param('pwaAppId') pwaAppId: string, @Body() body: RegisterSubscriberDto, @Req() req: any) {
    const clientIp = (req.headers['x-forwarded-for'] as string)?.split(',')[0]?.trim() || req.ip || '';
    return lastValueFrom(this.svc.RegisterSubscriber({ ...body, pwaAppId, clientIp }));
  }

  @Post('track')
  @ApiOperation({ summary: 'Track push event: opened / clicked / converted (public)' })
  trackEvent(@Body() body: TrackPushEventDto) {
    return lastValueFrom(this.svc.TrackPushEvent(body));
  }

  @Post('test/:pwaAppId')
  @ApiOperation({ summary: 'Send test push to all subscribers' })
  testBroadcast(@Param('pwaAppId') pwaAppId: string, @Body() body: TestBroadcastDto) {
    return lastValueFrom(this.svc.TestBroadcast({ ...body, pwaAppId }));
  }


  @Get('scenarios')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'List all push scenarios' })
  getScenarios(@GrpcUser() user: UserPayload) {
    this.assertPushAccess(user, false);
    return lastValueFrom(this.svc.GetScenarios({}));
  }

  @Get('scenarios/:id')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  getScenario(@Param('id') id: string, @GrpcUser() user: UserPayload) {
    this.assertPushAccess(user, false);
    return lastValueFrom(this.svc.GetScenario({ id }));
  }

  @Post('scenarios')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Create push scenario set' })
  createScenario(@Body() dto: CreateScenarioSetDto, @GrpcUser() user: UserPayload, @Req() req: any) {
    this.assertPushAccess(user, dto.scopeType === PushScenarioScopeType.GLOBAL);
    const payload = JSON.parse(JSON.stringify({ ...dto, userId: user.id }));
    return lastValueFrom(this.svc.CreateScenario(payload, buildGrpcMetadata(req)));
  }

  @Put('scenarios/:id')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Save full scenario config (metadata + all slots + rules). Frontend manages structure locally.' })
  async upsertScenario(@Param('id') id: string, @Body() dto: UpsertScenarioDto, @GrpcUser() user: UserPayload, @Req() req: any) {
    // Global applies when the incoming payload targets a global scope or the
    // edited scenario is already global.
    const isGlobal =
      dto.scopeType === PushScenarioScopeType.GLOBAL ||
      (await this.isGlobalScenario(id));
    this.assertPushAccess(user, isGlobal);
    const payload = JSON.parse(JSON.stringify({ ...dto, id, userId: user.id }));
    return lastValueFrom(this.svc.UpsertScenario(payload, buildGrpcMetadata(req)));
  }

  @Delete('scenarios/:id')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  async deleteScenario(@Param('id') id: string, @GrpcUser() user: UserPayload) {
    this.assertPushAccess(user, await this.isGlobalScenario(id));
    return lastValueFrom(this.svc.DeleteScenario({ id }));
  }
}
