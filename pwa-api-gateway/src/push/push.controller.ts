import {
  Controller, Get, Post, Put, Delete, Body, Param,
  UseGuards, Inject, OnModuleInit, Req,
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
  UpdateSubscriberStateDto,
  CreateScenarioSetDto,
} from '../../../pwa-shared/src';

interface ScenarioSlotInput {
  dayOfWeek: number;
  timeLocal: string;
  isActive?: boolean;
  rules: {
    conditionType: string;
    titleTemplate: string;
    bodyTemplate: string;
    baseLanguage?: string;
    isActive?: boolean;
  }[];
}

interface UpsertScenarioBody {
  name?: string;
  scopeType?: string;
  scopeValue?: string;
  isActive?: boolean;
  slots: ScenarioSlotInput[];
}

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

  constructor(@Inject('PUSH_SERVICE') private client: ClientGrpc) {}

  onModuleInit() {
    this.svc = this.client.getService<PushServiceClient>('PushService');
  }

  // ─── Public ─────────────────────────────────────────────────

  @Get('config/:pwaAppId')
  @ApiOperation({ summary: 'Get VAPID public key (public)' })
  getPushConfig(@Param('pwaAppId') pwaAppId: string) {
    return lastValueFrom(this.svc.GetPushConfig({ pwaAppId }));
  }

  @Post('subscribe/:pwaAppId')
  @ApiOperation({ summary: 'Register Web Push subscription (public)' })
  registerSubscription(@Param('pwaAppId') pwaAppId: string, @Body() body: RegisterSubscriberDto) {
    return lastValueFrom(this.svc.RegisterSubscriber({ ...body, pwaAppId }));
  }

  @Post('state/:pwaAppId')
  @ApiOperation({ summary: 'Update subscriber funnel state (public)' })
  updateState(@Param('pwaAppId') pwaAppId: string, @Body() body: UpdateSubscriberStateDto) {
    return lastValueFrom(this.svc.UpdateSubscriberState({ ...body, pwaAppId }));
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

  // ─── Scenarios (JWT required) ────────────────────────────────

  @Get('scenarios')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'List all push scenarios' })
  getScenarios() {
    return lastValueFrom(this.svc.GetScenarios({}));
  }

  @Get('scenarios/:id')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  getScenario(@Param('id') id: string) {
    return lastValueFrom(this.svc.GetScenario({ id }));
  }

  @Post('scenarios')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Create push scenario set' })
  createScenario(@Body() dto: CreateScenarioSetDto, @GrpcUser() user: UserPayload, @Req() req: any) {
    return lastValueFrom(this.svc.CreateScenario({ ...dto, userId: user.id }, buildGrpcMetadata(req)));
  }

  @Put('scenarios/:id')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Save full scenario config (metadata + all slots + rules). Frontend manages structure locally.' })
  upsertScenario(@Param('id') id: string, @Body() dto: UpsertScenarioBody, @GrpcUser() user: UserPayload, @Req() req: any) {
    return lastValueFrom(this.svc.UpsertScenario({ ...dto, id, userId: user.id }, buildGrpcMetadata(req)));
  }

  @Delete('scenarios/:id')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  deleteScenario(@Param('id') id: string) {
    return lastValueFrom(this.svc.DeleteScenario({ id }));
  }
}
