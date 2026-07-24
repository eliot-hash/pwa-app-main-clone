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
  ReserveOrganizationDomainFunds(data: {
    orgId: string;
    amount: string;
    referenceId: string;
  }): Observable<{
    reservationId: string;
    balanceBefore: string;
    balanceAfter: string;
  }>;
  ConfirmOrganizationDomainCharge(data: {
    reservationId: string;
  }): Observable<{ id: string; status: string }>;
  RefundOrganizationDomainCharge(data: {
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

  async reserveOrganizationDomainFunds(
    orgId: string,
    amount: string,
    referenceId: string,
  ) {
    return lastValueFrom(
      this.svc.ReserveOrganizationDomainFunds({ orgId, amount, referenceId }),
    );
  }

  async confirmOrganizationDomainCharge(reservationId: string) {
    return lastValueFrom(
      this.svc.ConfirmOrganizationDomainCharge({ reservationId }),
    );
  }

  async refundOrganizationDomainCharge(reservationId: string) {
    return lastValueFrom(
      this.svc.RefundOrganizationDomainCharge({ reservationId }),
    );
  }
}
