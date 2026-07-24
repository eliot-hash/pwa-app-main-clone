import { Inject, Injectable, OnModuleInit } from "@nestjs/common";
import { ClientGrpc } from "@nestjs/microservices";
import { lastValueFrom, Observable } from "rxjs";
import { Metadata } from "@grpc/grpc-js";
import {
  GetTeamBalanceRequest,
  GetOrganizationBalanceRequest,
  GetOrganizationStoredBalanceRequest,
  OperationsHistoryRequest,
  OrganizationOperationsHistoryRequest,
  ManualAdjustmentRequest,
  ManualOrganizationAdjustmentRequest,
  CreateCryptoPaymentRequest,
  CreateOrganizationCryptoPaymentRequest,
  WebhookPayload,
  GetPaymentStatusRequest,
  GetEstimateRequest,
  GetPendingPaymentRequest,
  GetOrganizationPendingPaymentRequest,
} from "../../../pwa-shared/src";

interface IBillingGrpcService {
  GetTeamBalance(
    data: GetTeamBalanceRequest,
    metadata?: Metadata,
  ): Observable<any>;
  GetOrganizationBalance(
    data: GetOrganizationBalanceRequest,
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
  GetOrganizationStoredBalance(
    data: GetOrganizationStoredBalanceRequest,
    metadata?: Metadata,
  ): Observable<any>;
  GetOrganizationOperationsHistory(
    data: OrganizationOperationsHistoryRequest,
    metadata?: Metadata,
  ): Observable<any>;
  ManualOrganizationCredit(
    data: ManualOrganizationAdjustmentRequest,
    metadata?: Metadata,
  ): Observable<any>;
  ManualOrganizationDebit(
    data: ManualOrganizationAdjustmentRequest,
    metadata?: Metadata,
  ): Observable<any>;
  CreateOrganizationCryptoPayment(
    data: CreateOrganizationCryptoPaymentRequest,
    metadata?: Metadata,
  ): Observable<any>;
  GetOrganizationPaymentStatus(
    data: GetPaymentStatusRequest,
    metadata?: Metadata,
  ): Observable<any>;
  GetOrganizationPendingPayment(
    data: GetOrganizationPendingPaymentRequest,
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

  async getOrganizationBalance(orgId: string, metadata?: Metadata) {
    return lastValueFrom(this.svc.GetOrganizationBalance({ orgId }, metadata));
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

  async getOrganizationStoredBalance(orgId: string, metadata?: Metadata) {
    return lastValueFrom(
      this.svc.GetOrganizationStoredBalance({ orgId }, metadata),
    );
  }

  async getOrganizationOperationsHistory(
    params: {
      orgId: string;
      limit?: number;
      offset?: number;
      type?: string;
      dateFrom?: string;
      dateTo?: string;
    },
    metadata?: Metadata,
  ) {
    return lastValueFrom(
      this.svc.GetOrganizationOperationsHistory(
        {
          orgId: params.orgId,
          pagination: { limit: params.limit, offset: params.offset },
          type: params.type,
          dateFrom: params.dateFrom,
          dateTo: params.dateTo,
        },
        metadata,
      ),
    );
  }

  async manualOrganizationCredit(
    data: ManualOrganizationAdjustmentRequest,
    metadata?: Metadata,
  ) {
    return lastValueFrom(this.svc.ManualOrganizationCredit(data, metadata));
  }

  async manualOrganizationDebit(
    data: ManualOrganizationAdjustmentRequest,
    metadata?: Metadata,
  ) {
    return lastValueFrom(this.svc.ManualOrganizationDebit(data, metadata));
  }

  async createOrganizationCryptoPayment(
    orgId: string,
    amount: string,
    paymentMethod: string,
    createdByName?: string,
    metadata?: Metadata,
  ) {
    return lastValueFrom(
      this.svc.CreateOrganizationCryptoPayment(
        { orgId, amount, paymentMethod, createdByName },
        metadata,
      ),
    );
  }

  async getOrganizationPaymentStatus(paymentId: string, metadata?: Metadata) {
    return lastValueFrom(
      this.svc.GetOrganizationPaymentStatus({ paymentId }, metadata),
    );
  }

  async getOrganizationPendingPayment(orgId: string, metadata?: Metadata) {
    return lastValueFrom(
      this.svc.GetOrganizationPendingPayment({ orgId }, metadata),
    );
  }
}
