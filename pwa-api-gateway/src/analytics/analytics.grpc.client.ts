import { Inject, Injectable, OnModuleInit } from "@nestjs/common";
import { ClientGrpc } from "@nestjs/microservices";
import { Metadata } from "@grpc/grpc-js";
import { lastValueFrom, Observable } from "rxjs";

interface AnalyticsService {
  GetGlobalAnalytics(
    data: { from: string; to: string; pwaAppId?: string; campaignId?: string; teamId?: string },
    md?: Metadata,
  ): Observable<any>;
  GetBatchAnalytics(
    data: { appIds: string[]; from?: string; to?: string },
    md?: Metadata,
  ): Observable<any>;
  GetPushAnalytics(
    data: any,
    md?: Metadata,
  ): Observable<any>;
}

@Injectable()
export class AnalyticsGrpcClient implements OnModuleInit {
  private svc!: AnalyticsService;

  constructor(@Inject("ANALYTICS_SERVICE_GRPC") private client: ClientGrpc) {}

  onModuleInit() {
    this.svc = this.client.getService<AnalyticsService>("AnalyticsService");
  }

  async getGlobalAnalytics(
    dto: { from: string; to: string; pwaAppId?: string; campaignId?: string; teamId?: string },
    metadata?: Metadata,
  ) {
    return await lastValueFrom(this.svc.GetGlobalAnalytics(dto, metadata));
  }

  async getBatchAnalytics(
    dto: { appIds: string[]; from?: string; to?: string },
    metadata?: Metadata,
  ) {
    return await lastValueFrom(this.svc.GetBatchAnalytics(dto, metadata));
  }

  async getPushAnalytics(dto: any, metadata?: Metadata) {
    return await lastValueFrom(this.svc.GetPushAnalytics(dto, metadata));
  }
}
