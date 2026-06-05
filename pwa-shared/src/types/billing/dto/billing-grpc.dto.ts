export interface BillingPaginationParams {
  limit?: number;
  offset?: number;
}

export interface GetTeamBalanceRequest {
  teamId: string;
}

export interface GetCampaignBalanceRequest {
  campaignId: string;
}

export interface GetCampaignStoredBalanceRequest {
  campaignId: string;
}

export interface OperationsHistoryRequest {
  teamId: string;
  pagination?: BillingPaginationParams;
  type?: string;
  dateFrom?: string;
  dateTo?: string;
}

export interface CampaignOperationsHistoryRequest {
  campaignId: string;
  pagination?: BillingPaginationParams;
  type?: string;
  dateFrom?: string;
  dateTo?: string;
}

export interface ManualAdjustmentRequest {
  teamId: string;
  amount: string;
  currency: string;
  reason: string;
  comment?: string;
  createdById: string;
  createdByName?: string;
  idempotencyKey?: string;
}

export interface ManualCampaignAdjustmentRequest {
  campaignId: string;
  amount: string;
  currency: string;
  reason: string;
  comment?: string;
  createdById: string;
  createdByName?: string;
  idempotencyKey?: string;
}

export interface ReserveFundsRequest {
  teamId: string;
  amount: string;
  referenceId: string;
}

export interface ReserveCampaignFundsRequest {
  campaignId: string;
  amount: string;
  referenceId: string;
}

export interface ConfirmChargeRequest {
  reservationId: string;
}

export interface RefundRequest {
  reservationId: string;
}

export interface CreateCryptoPaymentRequest {
  teamId: string;
  amount: string;
  paymentMethod: string;
  createdByName?: string;
}

export interface CreateCampaignCryptoPaymentRequest {
  campaignId: string;
  amount: string;
  paymentMethod: string;
  createdByName?: string;
}

export interface WebhookPayload {
  providerPaymentId: string;
  invoiceId?: string;
  status: string;
  actuallyPaid: string;
  orderId: string;
}

export interface GetPaymentStatusRequest {
  paymentId: string;
}

export interface GetEstimateRequest {
  amount: string;
  currency: string;
}

export interface GetPendingPaymentRequest {
  teamId: string;
}

export interface GetCampaignPendingPaymentRequest {
  campaignId: string;
}
