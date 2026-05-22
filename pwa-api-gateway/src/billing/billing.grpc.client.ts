import { Inject, Injectable, OnModuleInit } from "@nestjs/common";
import { ClientGrpc } from "@nestjs/microservices";
import { lastValueFrom, Observable } from "rxjs";
import { Metadata } from "@grpc/grpc-js";

interface IBillingGrpcService {
  GetTeamBalance(
    data: { teamId: string },
    metadata?: Metadata,
  ): Observable<any>;
  GetCampaignBalance(
    data: { campaignId: string },
    metadata?: Metadata,
  ): Observable<any>;
  GetOperationsHistory(
    data: {
      teamId: string;
      pagination?: { limit?: number; offset?: number };
      type?: string;
      dateFrom?: string;
      dateTo?: string;
    },
    metadata?: Metadata,
  ): Observable<any>;
  ManualCredit(
    data: {
      teamId: string;
      amount: string;
      currency: string;
      reason: string;
      comment?: string;
      createdById: string;
    },
    metadata?: Metadata,
  ): Observable<any>;
  ManualDebit(
    data: {
      teamId: string;
      amount: string;
      currency: string;
      reason: string;
      comment?: string;
      createdById: string;
    },
    metadata?: Metadata,
  ): Observable<any>;
  CreateCryptoPayment(
    data: { teamId: string; amount: string; paymentMethod: string; createdByName?: string },
    metadata?: Metadata,
  ): Observable<any>;
  ProcessPaymentWebhook(
    data: {
      providerPaymentId: string;
      invoiceId?: string;
      status: string;
      actuallyPaid: string;
      orderId: string;
    },
    metadata?: Metadata,
  ): Observable<any>;
  GetPaymentStatus(
    data: { paymentId: string },
    metadata?: Metadata,
  ): Observable<any>;
  GetEstimate(
    data: { amount: string; currency: string },
    metadata?: Metadata,
  ): Observable<any>;
  GetPendingPayment(
    data: { teamId: string },
    metadata?: Metadata,
  ): Observable<any>;
  GetCampaignStoredBalance(
    data: { campaignId: string },
    metadata?: Metadata,
  ): Observable<any>;
  GetCampaignOperationsHistory(
    data: {
      campaignId: string;
      pagination?: { limit?: number; offset?: number };
      type?: string;
      dateFrom?: string;
      dateTo?: string;
    },
    metadata?: Metadata,
  ): Observable<any>;
  ManualCampaignCredit(
    data: {
      campaignId: string;
      amount: string;
      currency: string;
      reason: string;
      comment?: string;
      createdById: string;
      createdByName?: string;
    },
    metadata?: Metadata,
  ): Observable<any>;
  ManualCampaignDebit(
    data: {
      campaignId: string;
      amount: string;
      currency: string;
      reason: string;
      comment?: string;
      createdById: string;
      createdByName?: string;
    },
    metadata?: Metadata,
  ): Observable<any>;
  CreateCampaignCryptoPayment(
    data: { campaignId: string; amount: string; paymentMethod: string; createdByName?: string },
    metadata?: Metadata,
  ): Observable<any>;
  GetCampaignPaymentStatus(
    data: { paymentId: string },
    metadata?: Metadata,
  ): Observable<any>;
  GetCampaignPendingPayment(
    data: { campaignId: string },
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

  async manualCredit(
    data: {
      teamId: string;
      amount: string;
      currency: string;
      reason: string;
      comment?: string;
      createdById: string;
      createdByName?: string;
    },
    metadata?: Metadata,
  ) {
    return lastValueFrom(this.svc.ManualCredit(data, metadata));
  }

  async manualDebit(
    data: {
      teamId: string;
      amount: string;
      currency: string;
      reason: string;
      comment?: string;
      createdById: string;
      createdByName?: string;
    },
    metadata?: Metadata,
  ) {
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
      this.svc.CreateCryptoPayment({ teamId, amount, paymentMethod, createdByName }, metadata),
    );
  }

  async processPaymentWebhook(
    data: {
      providerPaymentId: string;
      invoiceId?: string;
      status: string;
      actuallyPaid: string;
      orderId: string;
    },
    metadata?: Metadata,
  ) {
    return lastValueFrom(
      this.svc.ProcessPaymentWebhook(data, metadata ?? new Metadata()),
    );
  }

  async getPaymentStatus(paymentId: string, metadata?: Metadata) {
    return lastValueFrom(this.svc.GetPaymentStatus({ paymentId }, metadata));
  }

  async getEstimate(amount: string, currency: string, metadata?: Metadata) {
    return lastValueFrom(
      this.svc.GetEstimate({ amount, currency }, metadata),
    );
  }

  async getPendingPayment(teamId: string, metadata?: Metadata) {
    return lastValueFrom(this.svc.GetPendingPayment({ teamId }, metadata));
  }

  async getCampaignStoredBalance(campaignId: string, metadata?: Metadata) {
    return lastValueFrom(this.svc.GetCampaignStoredBalance({ campaignId }, metadata));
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
    data: {
      campaignId: string;
      amount: string;
      currency: string;
      reason: string;
      comment?: string;
      createdById: string;
      createdByName?: string;
    },
    metadata?: Metadata,
  ) {
    return lastValueFrom(this.svc.ManualCampaignCredit(data, metadata));
  }

  async manualCampaignDebit(
    data: {
      campaignId: string;
      amount: string;
      currency: string;
      reason: string;
      comment?: string;
      createdById: string;
      createdByName?: string;
    },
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
      this.svc.CreateCampaignCryptoPayment({ campaignId, amount, paymentMethod, createdByName }, metadata),
    );
  }

  async getCampaignPaymentStatus(paymentId: string, metadata?: Metadata) {
    return lastValueFrom(this.svc.GetCampaignPaymentStatus({ paymentId }, metadata));
  }

  async getCampaignPendingPayment(campaignId: string, metadata?: Metadata) {
    return lastValueFrom(this.svc.GetCampaignPendingPayment({ campaignId }, metadata));
  }
}
