import { Test } from "@nestjs/testing";
import { InstallChargeConsumer } from "./install-charge.consumer";
import { BalanceService } from "../balance/balance.service";
import { CampaignBalanceService } from "../campaign-balance/campaign-balance.service";
import { InstallCostService } from "../install-cost/install-cost.service";
import Decimal from "decimal.js";
import { BalanceOperationType } from "../../../pwa-prisma/src";

const mockBalanceService = { debit: jest.fn() };
const mockCampaignBalanceService = { debit: jest.fn() };
const mockInstallCostService = { getInstallCost: jest.fn() };

describe("InstallChargeConsumer", () => {
  let consumer: InstallChargeConsumer;

  beforeEach(async () => {
    jest.clearAllMocks();
    const module = await Test.createTestingModule({
      providers: [
        InstallChargeConsumer,
        { provide: BalanceService, useValue: mockBalanceService },
        {
          provide: CampaignBalanceService,
          useValue: mockCampaignBalanceService,
        },
        { provide: InstallCostService, useValue: mockInstallCostService },
      ],
    }).compile();

    consumer = module.get(InstallChargeConsumer);
  });

  it("should debit team balance for install when cost > 0", async () => {
    mockInstallCostService.getInstallCost.mockResolvedValueOnce(new Decimal("0.05"));
    mockBalanceService.debit.mockResolvedValueOnce({ id: "op-1" });

    await consumer.handleInstallCharge({
      sessionId: "sess-1",
      teamId: "team-1",
      campaignId: "camp-1",
      pwaAppId: "pwa-1",
      leadEventLogId: "lead-1",
    });

    expect(mockBalanceService.debit).toHaveBeenCalledWith({
      teamId: "team-1",
      amount: new Decimal("0.05"),
      type: BalanceOperationType.install_charge,
      allowNegative: true,
      referenceType: "lead_event_log",
      referenceId: "lead-1",
    });
    expect(mockCampaignBalanceService.debit).not.toHaveBeenCalled();
  });

  it("should debit campaign balance when PWA has no team (org-owned)", async () => {
    mockInstallCostService.getInstallCost.mockResolvedValueOnce(new Decimal("0.05"));
    mockCampaignBalanceService.debit.mockResolvedValueOnce({ id: "op-c1" });

    await consumer.handleInstallCharge({
      sessionId: "sess-org",
      teamId: null,
      campaignId: "camp-1",
      pwaAppId: "pwa-1",
      leadEventLogId: "lead-org",
    });

    expect(mockCampaignBalanceService.debit).toHaveBeenCalledWith({
      campaignId: "camp-1",
      amount: new Decimal("0.05"),
      type: BalanceOperationType.install_charge,
      allowNegative: true,
      referenceType: "lead_event_log",
      referenceId: "lead-org",
    });
    expect(mockBalanceService.debit).not.toHaveBeenCalled();
  });

  it("should still call debit with zero amount when cost = 0 (records operation for history)", async () => {
    mockInstallCostService.getInstallCost.mockResolvedValueOnce(new Decimal("0"));
    mockBalanceService.debit.mockResolvedValueOnce({ id: "op-2" });

    await consumer.handleInstallCharge({
      sessionId: "sess-2",
      teamId: "team-2",
      campaignId: "camp-1",
      pwaAppId: "pwa-1",
      leadEventLogId: "lead-2",
    });

    expect(mockBalanceService.debit).toHaveBeenCalledWith(
      expect.objectContaining({
        teamId: "team-2",
        amount: new Decimal("0"),
        referenceId: "lead-2",
      }),
    );
  });

  it("should log error and not throw when debit fails", async () => {
    mockInstallCostService.getInstallCost.mockResolvedValueOnce(new Decimal("0.05"));
    mockBalanceService.debit.mockRejectedValueOnce(new Error("DB error"));

    await expect(
      consumer.handleInstallCharge({
        sessionId: "sess-3",
        teamId: "team-3",
        campaignId: "camp-1",
        pwaAppId: "pwa-1",
        leadEventLogId: "lead-3",
      }),
    ).resolves.not.toThrow();
  });
});
