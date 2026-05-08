import { Controller, Post, Body, Param, Get, UseGuards, ForbiddenException, Inject, OnModuleInit, Req } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiBearerAuth } from '@nestjs/swagger';
import { ClientGrpc } from '@nestjs/microservices';
import { JwtAuthGuard } from '../common/jwt-auth.guard';
import { GrpcUser } from '../../../pwa-shared/src/modules/auth/decorators/grpc-user.decorator';
import { UserPayload } from '../../../pwa-shared/src/types/auth/dto/user-payload.dto';
import { PwaManagerGrpcClient } from '../pwa-manager/apps-manager/pwa-manager.grpc.client';
import { lastValueFrom, Observable } from 'rxjs';
import { buildGrpcMetadata } from '../common/jwt-to-metadata';
import {
  CreatePushCampaignDto,
  RegisterSubscriberDto,
  TestBroadcastDto,
  RunCampaignDispatchDto,
  GetPushConfigDto,
} from '../../../pwa-shared/src';

interface PushServiceClient {
  CreateCampaign(data: CreatePushCampaignDto, md?: any): Observable<any>;
  FindCampaigns(data: GetPushConfigDto, md?: any): Observable<any>;
  RunCampaignDispatch(data: RunCampaignDispatchDto, md?: any): Observable<any>;
  GetPushConfig(data: GetPushConfigDto): Observable<any>;
  RegisterSubscriber(data: RegisterSubscriberDto): Observable<any>;
  TestBroadcast(data: TestBroadcastDto): Observable<any>;
}

@ApiTags('Push Campaigns')
@Controller('push-campaigns')
export class PushCampaignController implements OnModuleInit {
  private svc!: PushServiceClient;

  constructor(
    @Inject('PUSH_SERVICE') private client: ClientGrpc,
    private readonly pwaClient: PwaManagerGrpcClient,
  ) {}

  onModuleInit() {
    this.svc = this.client.getService<PushServiceClient>('PushService');
  }

  private async validatePwaAccess(pwaAppId: string, user: UserPayload, req: any) {
    // Get PWA details from pwa-manager microservice
    const pwaApp = await this.pwaClient.findOne(pwaAppId, buildGrpcMetadata(req));
    
    // Check ownership limits
    if (!pwaApp) {
      throw new ForbiddenException('PWA App not found or access denied');
    }

    const { scope, contextId } = user;
    if (scope === 'SYSTEM') return true;
    
    if (scope === 'CAMPAIGN' && pwaApp.campaign_id !== contextId) {
      throw new ForbiddenException('You do not have access to this campaign PWA');
    }

    if (scope === 'TEAM' && pwaApp.team_id !== contextId) {
      throw new ForbiddenException('You do not have access to this team PWA');
    }

    return true;
  }

  // ─── Public endpoints (no JWT) ───────────────────────────────

  @Get('config/:pwaAppId')
  @ApiOperation({ summary: 'Get VAPID public key for PWA Service Worker (public)' })
  @ApiResponse({ status: 200, description: 'Returns VAPID public key' })
  async getPushConfig(@Param('pwaAppId') pwaAppId: string) {
    return lastValueFrom(this.svc.GetPushConfig({ pwaAppId }));
  }

  @Post('subscribe/:pwaAppId')
  @ApiOperation({ summary: 'Register Web Push subscription from browser (public)' })
  @ApiResponse({ status: 201, description: 'Subscription registered' })
  async registerSubscription(
    @Param('pwaAppId') pwaAppId: string,
    @Body() body: { endpoint: string; p256dh: string; authKey: string; lang?: string; timezone?: string },
  ) {
    return lastValueFrom(this.svc.RegisterSubscriber({ ...body, pwaAppId }));
  }

  @Post('test/:pwaAppId')
  @ApiOperation({ summary: 'Send a test push to all active subscribers (public, no auth)' })
  @ApiResponse({ status: 201, description: 'Returns sent/failed counts' })
  async testBroadcast(
    @Param('pwaAppId') pwaAppId: string,
    @Body() body: { title: string; body: string; deeplink?: string },
  ) {
    return lastValueFrom(this.svc.TestBroadcast({ pwaAppId, ...body }));
  }

  // ─── Protected endpoints (JWT required) ─────────────────────

  @Post()
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Create a new push campaign' })
  @ApiResponse({ status: 201, description: 'Campaign created' })
  async createCampaign(@Body() createDto: any, @GrpcUser() user: UserPayload, @Req() req: any) {
    if (!createDto.pwaAppId) throw new ForbiddenException('pwaAppId is required');
    await this.validatePwaAccess(createDto.pwaAppId, user, req);
    
    return lastValueFrom(this.svc.CreateCampaign(createDto, buildGrpcMetadata(req)));
  }

  @Get(':pwaAppId')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Get campaigns for a PWA' })
  async getCampaigns(@Param('pwaAppId') pwaAppId: string, @GrpcUser() user: UserPayload, @Req() req: any) {
    await this.validatePwaAccess(pwaAppId, user, req);
    return lastValueFrom(this.svc.FindCampaigns({ pwaAppId }, buildGrpcMetadata(req)));
  }

  @Post(':campaignId/start')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Start a push campaign' })
  async startCampaign(@Param('campaignId') campaignId: string, @Req() req: any) {
    return lastValueFrom(this.svc.RunCampaignDispatch({ campaignId }, buildGrpcMetadata(req)));
  }
}
