import { Inject, Injectable, OnModuleInit } from "@nestjs/common";
import { ClientGrpc } from "@nestjs/microservices";
import { lastValueFrom, Observable } from "rxjs";
import { Metadata } from "@grpc/grpc-js";
import {
  GetTeamBalanceRequest,
  GetCampaignBalanceRequest,
  GetCampaignStoredBalanceRequest,
  OperationsHistoryRequest,
  CampaignOperationsHistoryRequest,
  ManualAdjustmentRequest,
  ManualCampaignAdjustmentRequest,
  CreateCryptoPaymentRequest,
  CreateCampaignCryptoPaymentRequest,
  WebhookPayload,
  GetPaymentStatusRequest,
  GetEstimateRequest,
  GetPendingPaymentRequest,
  GetCampaignPendingPaymentRequest,
} from "../../../pwa-shared/src";

interface IBillingGrpcService {
  GetTeamBalance(
    data: GetTeamBalanceRequest,
    metadata?: Metadata,
  ): Observable<any>;
  GetCampaignBalance(
    data: GetCampaignBalanceRequest,
    metadata?: Metadata,
  ): Observable<any>;
  GetOperationsHistory(
    data: OperationsHistoryRequest,
    metadata?: Metadata,
  ): Observable<any>;
  ManualCredit(
    data: ManualAdjustmentRequest,
    metadata?: Metadata,
  ): Observable<any>;
  ManualDebit(
    data: ManualAdjustmentRequest,
    metadata?: Metadata,
  ): Observable<any>;
  CreateCryptoPayment(
    data: CreateCryptoPaymentRequest,
    metadata?: Metadata,
  ): Observable<any>;
  ProcessPaymentWebhook(
    data: WebhookPayload,
    metadata?: Metadata,
  ): Observable<any>;
  GetPaymentStatus(
    data: GetPaymentStatusRequest,
    metadata?: Metadata,
  ): Observable<any>;
  GetEstimate(data: GetEstimateRequest, metadata?: Metadata): Observable<any>;
  GetPendingPayment(
    data: GetPendingPaymentRequest,
    metadata?: Metadata,
  ): Observable<any>;
  GetCampaignStoredBalance(
    data: GetCampaignStoredBalanceRequest,
    metadata?: Metadata,
  ): Observable<any>;
  GetCampaignOperationsHistory(
    data: CampaignOperationsHistoryRequest,
    metadata?: Metadata,
  ): Observable<any>;
  ManualCampaignCredit(
    data: ManualCampaignAdjustmentRequest,
    metadata?: Metadata,
  ): Observable<any>;
  ManualCampaignDebit(
    data: ManualCampaignAdjustmentRequest,
    metadata?: Metadata,
  ): Observable<any>;
  CreateCampaignCryptoPayment(
    data: CreateCampaignCryptoPaymentRequest,
    metadata?: Metadata,
  ): Observable<any>;
  GetCampaignPaymentStatus(
    data: GetPaymentStatusRequest,
    metadata?: Metadata,
  ): Observable<any>;
  GetCampaignPendingPayment(
    data: GetCampaignPendingPaymentRequest,
    metadata?: Metadata,
  ): Observable<any>;
}

@Injectable()
export class BillingGrpcClient implements OnModuleInit {
  private svc!: IBillingGrpcService;

  constructor(
    @Inject("BILLING_SERVICE_GRPC") private readonly client: ClientGrpc,
  ) {}

  onModuleInit() {
    this.svc = this.client.getService<IBillingGrpcService>("BillingService");
  }

  async getTeamBalance(teamId: string, metadata?: Metadata) {
    return lastValueFrom(this.svc.GetTeamBalance({ teamId }, metadata));
  }

  async getCampaignBalance(campaignId: string, metadata?: Metadata) {
    return lastValueFrom(this.svc.GetCampaignBalance({ campaignId }, metadata));
  }

  async getOperationsHistory(
    params: {
      teamId: string;
      limit?: number;
      offset?: number;
      type?: string;
      dateFrom?: string;
      dateTo?: string;
    },
    metadata?: Metadata,
  ) {
    return lastValueFrom(
      this.svc.GetOperationsHistory(
        {
          teamId: params.teamId,
          pagination: { limit: params.limit, offset: params.offset },
          type: params.type,
          dateFrom: params.dateFrom,
          dateTo: params.dateTo,
        },
        metadata,
      ),
    );
  }

  async manualCredit(data: ManualAdjustmentRequest, metadata?: Metadata) {
    return lastValueFrom(this.svc.ManualCredit(data, metadata));
  }

  async manualDebit(data: ManualAdjustmentRequest, metadata?: Metadata) {
    return lastValueFrom(this.svc.ManualDebit(data, metadata));
  }

  async createCryptoPayment(
    teamId: string,
    amount: string,
    paymentMethod: string,
    createdByName?: string,
    metadata?: Metadata,
  ) {
    return lastValueFrom(
      this.svc.CreateCryptoPayment(
        { teamId, amount, paymentMethod, createdByName },
        metadata,
      ),
    );
  }

  async processPaymentWebhook(data: WebhookPayload, metadata?: Metadata) {
    return lastValueFrom(
      this.svc.ProcessPaymentWebhook(data, metadata ?? new Metadata()),
    );
  }

  async getPaymentStatus(paymentId: string, metadata?: Metadata) {
    return lastValueFrom(this.svc.GetPaymentStatus({ paymentId }, metadata));
  }

  async getEstimate(amount: string, currency: string, metadata?: Metadata) {
    return lastValueFrom(this.svc.GetEstimate({ amount, currency }, metadata));
  }

  async getPendingPayment(teamId: string, metadata?: Metadata) {
    return lastValueFrom(this.svc.GetPendingPayment({ teamId }, metadata));
  }

  async getCampaignStoredBalance(campaignId: string, metadata?: Metadata) {
    return lastValueFrom(
      this.svc.GetCampaignStoredBalance({ campaignId }, metadata),
    );
  }

  async getCampaignOperationsHistory(
    params: {
      campaignId: string;
      limit?: number;
      offset?: number;
      type?: string;
      dateFrom?: string;
      dateTo?: string;
    },
    metadata?: Metadata,
  ) {
    return lastValueFrom(
      this.svc.GetCampaignOperationsHistory(
        {
          campaignId: params.campaignId,
          pagination: { limit: params.limit, offset: params.offset },
          type: params.type,
          dateFrom: params.dateFrom,
          dateTo: params.dateTo,
        },
        metadata,
      ),
    );
  }

  async manualCampaignCredit(
    data: ManualCampaignAdjustmentRequest,
    metadata?: Metadata,
  ) {
    return lastValueFrom(this.svc.ManualCampaignCredit(data, metadata));
  }

  async manualCampaignDebit(
    data: ManualCampaignAdjustmentRequest,
    metadata?: Metadata,
  ) {
    return lastValueFrom(this.svc.ManualCampaignDebit(data, metadata));
  }

  async createCampaignCryptoPayment(
    campaignId: string,
    amount: string,
    paymentMethod: string,
    createdByName?: string,
    metadata?: Metadata,
  ) {
    return lastValueFrom(
      this.svc.CreateCampaignCryptoPayment(
        { campaignId, amount, paymentMethod, createdByName },
        metadata,
      ),
    );
  }

  async getCampaignPaymentStatus(paymentId: string, metadata?: Metadata) {
    return lastValueFrom(
      this.svc.GetCampaignPaymentStatus({ paymentId }, metadata),
    );
  }

  async getCampaignPendingPayment(campaignId: string, metadata?: Metadata) {
    return lastValueFrom(
      this.svc.GetCampaignPendingPayment({ campaignId }, metadata),
    );
  }
}
