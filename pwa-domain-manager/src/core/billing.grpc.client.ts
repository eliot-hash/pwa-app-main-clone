import { Inject, Injectable, Logger, OnModuleInit } from "@nestjs/common";
import { ClientGrpc } from "@nestjs/microservices";
import { lastValueFrom, Observable } from "rxjs";

interface IBillingGrpcService {
  ReserveDomainFunds(data: {
    teamId: string;
    amount: string;
    referenceId: string;
  }): Observable<{
    reservationId: string;
    balanceBefore: string;
    balanceAfter: string;
  }>;
  ConfirmDomainCharge(data: {
    reservationId: string;
  }): Observable<{ id: string; status: string }>;
  RefundDomainCharge(data: {
    reservationId: string;
  }): Observable<{ id: string; status: string }>;
  ReserveCampaignDomainFunds(data: {
    campaignId: string;
    amount: string;
    referenceId: string;
  }): Observable<{
    reservationId: string;
    balanceBefore: string;
    balanceAfter: string;
  }>;
  ConfirmCampaignDomainCharge(data: {
    reservationId: string;
  }): Observable<{ id: string; status: string }>;
  RefundCampaignDomainCharge(data: {
    reservationId: string;
  }): Observable<{ id: string; status: string }>;
}

@Injectable()
export class BillingGrpcClient implements OnModuleInit {
  private readonly logger = new Logger(BillingGrpcClient.name);
  private svc!: IBillingGrpcService;

  constructor(
    @Inject("BILLING_GRPC_CLIENT") private readonly client: ClientGrpc,
  ) {}

  onModuleInit() {
    this.svc = this.client.getService<IBillingGrpcService>("BillingService");
  }

  async reserveDomainFunds(
    teamId: string,
    amount: string,
    referenceId: string,
  ) {
    return lastValueFrom(
      this.svc.ReserveDomainFunds({ teamId, amount, referenceId }),
    );
  }

  async confirmDomainCharge(reservationId: string) {
    return lastValueFrom(this.svc.ConfirmDomainCharge({ reservationId }));
  }

  async refundDomainCharge(reservationId: string) {
    return lastValueFrom(this.svc.RefundDomainCharge({ reservationId }));
  }

  async reserveCampaignDomainFunds(
    campaignId: string,
    amount: string,
    referenceId: string,
  ) {
    return lastValueFrom(
      this.svc.ReserveCampaignDomainFunds({ campaignId, amount, referenceId }),
    );
  }

  async confirmCampaignDomainCharge(reservationId: string) {
    return lastValueFrom(
      this.svc.ConfirmCampaignDomainCharge({ reservationId }),
    );
  }

  async refundCampaignDomainCharge(reservationId: string) {
    return lastValueFrom(
      this.svc.RefundCampaignDomainCharge({ reservationId }),
    );
  }
}
