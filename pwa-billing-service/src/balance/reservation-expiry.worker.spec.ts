import { Test, TestingModule } from "@nestjs/testing";
import { ReservationExpiryWorker } from "./reservation-expiry.worker";
import { BalanceService } from "./balance.service";
import { BalanceRepository } from "./balance.repository";
import { BalanceOperationType, OperationStatus } from "../../../pwa-prisma/src";
import Decimal from "decimal.js";

const mockRepo = {
  findExpiredReservations: jest.fn(),
};

const mockBalanceService = {
  refundDomainCharge: jest.fn(),
};

describe("ReservationExpiryWorker", () => {
  let worker: ReservationExpiryWorker;

  beforeEach(async () => {
    jest.clearAllMocks();
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        ReservationExpiryWorker,
        { provide: BalanceRepository, useValue: mockRepo },
        { provide: BalanceService, useValue: mockBalanceService },
      ],
    }).compile();

    worker = module.get(ReservationExpiryWorker);
  });

  it("should refund all expired reservations", async () => {
    mockRepo.findExpiredReservations.mockResolvedValue([
      { id: "res-1", teamId: "team-1", amount: new Decimal("-10"), type: BalanceOperationType.domain_purchase, status: OperationStatus.pending },
      { id: "res-2", teamId: "team-2", amount: new Decimal("-20"), type: BalanceOperationType.domain_purchase, status: OperationStatus.pending },
    ]);
    mockBalanceService.refundDomainCharge.mockResolvedValue({});

    await worker.expireReservations();

    expect(mockRepo.findExpiredReservations).toHaveBeenCalledWith(30);
    expect(mockBalanceService.refundDomainCharge).toHaveBeenCalledTimes(2);
    expect(mockBalanceService.refundDomainCharge).toHaveBeenCalledWith("res-1");
    expect(mockBalanceService.refundDomainCharge).toHaveBeenCalledWith("res-2");
  });

  it("should continue refunding if one reservation fails", async () => {
    mockRepo.findExpiredReservations.mockResolvedValue([
      { id: "res-1", teamId: "team-1" },
      { id: "res-2", teamId: "team-2" },
    ]);
    mockBalanceService.refundDomainCharge
      .mockRejectedValueOnce(new Error("billing unavailable"))
      .mockResolvedValueOnce({});

    await worker.expireReservations();

    expect(mockBalanceService.refundDomainCharge).toHaveBeenCalledTimes(2);
  });

  it("should do nothing when no expired reservations", async () => {
    mockRepo.findExpiredReservations.mockResolvedValue([]);

    await worker.expireReservations();

    expect(mockBalanceService.refundDomainCharge).not.toHaveBeenCalled();
  });
});
