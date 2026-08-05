import { Test, TestingModule } from "@nestjs/testing";
import { Logger } from "@nestjs/common";
import { EventType, LogStatus, Status } from "@prisma/client";
import axios from "axios";
import { EventHandlerCoreService } from "./event-handler.core.service";
import { EventHandlerRepository } from "./event-handler.repository";
import { ViewContentDto } from "../../../pwa-shared/src/types/event-handler/dto/view-content.dto";
import { PwaFirstOpenDto } from "../../../pwa-shared/src/types/event-handler/dto/first-open.dto";
import { FbEventEnum } from "../../../pwa-shared/src/types/event-handler/common.types";
import { EventMeta } from "../../../pwa-shared/src/types/event-handler/payload/capi.payload";
import { FbEventDto } from "../../../pwa-shared/src/types/event-handler/dto/event.dto";
import { RpcException } from "@nestjs/microservices";
import { EventLogKafkaProducer } from "../kafka/event-log.kafka.producer";
import { Counter, Histogram } from "prom-client";

// Force the real CAPI path (axios) instead of the FB_MOCK short-circuit so we
// can assert one FB POST per pixel.
delete process.env.FB_MOCK;

// axios is mocked so each pixel's CAPI POST is a controllable jest.fn.
jest.mock("axios", () => {
  const post = jest.fn();
  const isAxiosError = jest.fn(() => true);
  return { __esModule: true, default: { post, isAxiosError }, post, isAxiosError };
});
const mockedAxios = axios as unknown as {
  post: jest.Mock;
  isAxiosError: jest.Mock;
};

const testPixelIdA = BigInt("826333636840272");
const testPixelIdB = BigInt("111222333444555");
const testPwaDomain = "pwaservice.site";
const testPwaAppId = "pwa-app-1";
const testSessionId = "session-1";
const testUserAgent =
  "Mozilla/5.0 (Linux; Android 9; SM-J730G) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/84.0.4147.89 Mobile Safari/537.36";
const testIp = "168.197.219.100";

const mockGeoLookup = jest.fn().mockReturnValue({ country: "UA" });
jest.mock("geoip-country", () => ({
  lookup: (ip: string) => mockGeoLookup(ip),
}));

// Two pixels the PWA tracks — every event should fan out to both.
const pixelA = {
  id: "pixel-token-a",
  pixelId: testPixelIdA,
  token: "token-a",
  status: Status.active,
  consecutiveErrors: 0,
};
const pixelB = {
  id: "pixel-token-b",
  pixelId: testPixelIdB,
  token: "token-b",
  status: Status.active,
  consecutiveErrors: 0,
};

// A session no longer carries a meaningful pixelId; only pwaAppId drives dispatch.
const mockSession = { id: testSessionId, pwaAppId: testPwaAppId } as any;

class MockLogsProducer {
  createLog = jest.fn().mockResolvedValue({ success: true });
}

describe("EventHandlerCoreService", () => {
  let service: EventHandlerCoreService;
  let logs: MockLogsProducer;

  const mockRepo = {
    upsertSession: jest.fn(),
    getSessionById: jest.fn(),
    getPwaPixels: jest.fn(),
    isSessionEventLogExists: jest.fn(),
    getPwaEventProfileByDomain: jest.fn(),
    markTokenHealthy: jest.fn(),
    markTokenError: jest.fn(),
  };

  const counterChild = { inc: jest.fn() };
  const counterMock = {
    inc: jest.fn(),
    labels: jest.fn(() => counterChild),
  } as unknown as Counter<string>;

  const histogramChild = {
    observe: jest.fn(),
    startTimer: jest.fn(() => jest.fn()),
  };

  const histogramMock = {
    observe: jest.fn(),
    startTimer: jest.fn(() => jest.fn()),
    labels: jest.fn(() => histogramChild),
  } as unknown as Histogram<string>;

  beforeAll(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        EventHandlerCoreService,
        { provide: EventHandlerRepository, useValue: mockRepo },
        { provide: "PROM_METRIC_FB_CAPI_EVENTS_TOTAL", useValue: counterMock },
        {
          provide: "PROM_METRIC_FB_CAPI_DURATION_SECONDS",
          useValue: histogramMock,
        },
        { provide: EventLogKafkaProducer, useClass: MockLogsProducer },
        {
          provide: "PUSH_SERVICE",
          useValue: {
            getService: () => ({
              UpdateSubscriberState: () => ({ subscribe: jest.fn() }),
            }),
          },
        },
      ],
    }).compile();

    service = module.get(EventHandlerCoreService);
    logs = module.get(EventLogKafkaProducer);
    service.onModuleInit();
  });

  beforeEach(() => {
    jest.clearAllMocks();
    jest.spyOn(Logger.prototype, "debug").mockImplementation(() => {});
    jest.spyOn(Logger.prototype, "log").mockImplementation(() => {});
    jest.spyOn(Logger.prototype, "warn").mockImplementation(() => {});
    jest.spyOn(Logger.prototype, "error").mockImplementation(() => {});

    // Default happy-path wiring.
    mockRepo.upsertSession.mockResolvedValue({
      session: mockSession,
      domainId: "domain-1",
    });
    mockRepo.getSessionById.mockResolvedValue(mockSession);
    mockRepo.getPwaPixels.mockResolvedValue([pixelA, pixelB]);
    mockRepo.isSessionEventLogExists.mockResolvedValue(false);
    mockRepo.getPwaEventProfileByDomain.mockResolvedValue(null);
    mockRepo.markTokenHealthy.mockResolvedValue({});
    mockRepo.markTokenError.mockResolvedValue({});
    logs.createLog.mockResolvedValue({ success: true });

    mockedAxios.post.mockResolvedValue({
      data: { fbtrace_id: "trace-1" },
      status: 200,
    });
  });

  describe("viewContent", () => {
    const makeDto = (): ViewContentDto & { _meta: EventMeta } => ({
      pwaDomain: testPwaDomain,
      landingUrl: `https://${testPwaDomain}`,
      queryStringRaw: "q=1",
      _meta: {
        fbclid: "fb-test-1",
        offerId: "offer-a",
        utmSource: "fb-ad",
        clientIp: testIp,
        userAgent: testUserAgent,
        pwaDomain: testPwaDomain,
      },
    });

    it("creates the session and returns its id", async () => {
      const res = await service.viewContent(makeDto());
      expect(res.success).toBe(true);
      expect(res.sessionId).toBe(testSessionId);
      expect(mockRepo.upsertSession).toHaveBeenCalledTimes(1);
    });

    it("fans the event out to every pixel the PWA tracks", async () => {
      await service.viewContent(makeDto());

      expect(mockRepo.getPwaPixels).toHaveBeenCalledWith(testPwaAppId);
      // One CAPI POST per pixel.
      expect(mockedAxios.post).toHaveBeenCalledTimes(2);
    });

    it("writes one event log carrying a result for each pixel", async () => {
      await service.viewContent(makeDto());

      expect(logs.createLog).toHaveBeenCalledTimes(1);
      const logArg = logs.createLog.mock.calls[0][0];
      expect(logArg.eventType).toBe("ViewContent");
      expect(logArg.pixelId).toBeUndefined();
      expect(logArg.status).toBeUndefined();
      expect(logArg.pixelResults).toHaveLength(2);
      expect(logArg.pixelResults.map((r: any) => r.pixelTokenId)).toEqual([
        pixelA.id,
        pixelB.id,
      ]);
      expect(logArg.pixelResults.every((r: any) => r.status === "success")).toBe(
        true,
      );
    });
  });

  describe("pwaFirstOpen", () => {
    const makeDto = (): PwaFirstOpenDto & { _meta: EventMeta } => ({
      sessionId: testSessionId,
      pwaDomain: testPwaDomain,
      _meta: {
        clientIp: testIp,
        userAgent: testUserAgent,
        pwaDomain: testPwaDomain,
      },
    });

    it("dispatches a Lead to all pixels and records the event", async () => {
      const result = await service.pwaFirstOpen(makeDto());

      expect(result.success).toBe(true);
      expect(mockRepo.getPwaPixels).toHaveBeenCalledWith(testPwaAppId);
      expect(mockedAxios.post).toHaveBeenCalledTimes(2);

      expect(logs.createLog).toHaveBeenCalledTimes(1);
      const logArg = logs.createLog.mock.calls[0][0];
      expect(logArg.eventType).toBe("Lead");
      expect(logArg.pixelResults).toHaveLength(2);
    });

    it("returns success without dispatch when the session is missing", async () => {
      mockRepo.getSessionById.mockResolvedValueOnce(null);

      const result = await service.pwaFirstOpen(makeDto());

      expect(result.success).toBe(true);
      expect(mockRepo.getPwaPixels).not.toHaveBeenCalled();
      expect(mockedAxios.post).not.toHaveBeenCalled();
    });
  });

  describe("event() for different FbEventEnum", () => {
    const baseMeta: EventMeta = {
      clientIp: testIp,
      userAgent: testUserAgent,
      pwaDomain: testPwaDomain,
    };

    const makeDto = (): FbEventDto & { _meta: EventMeta } => ({
      sessionId: testSessionId,
      pwaDomain: testPwaDomain,
      value: 99.99,
      currency: "USD",
      _meta: baseMeta,
    });

    it("Reg → CompleteRegistration fans out to every pixel", async () => {
      const result = await service.event(FbEventEnum.Reg, makeDto());

      expect(result.success).toBe(true);
      expect(mockedAxios.post).toHaveBeenCalledTimes(2);
      const logArg = logs.createLog.mock.calls[0][0];
      expect(logArg.eventType).toBe("CompleteRegistration");
      expect(logArg.pixelResults).toHaveLength(2);
    });

    it("Dep → Purchase fans out to every pixel", async () => {
      const result = await service.event(FbEventEnum.Dep, makeDto());

      expect(result.success).toBe(true);
      expect(mockedAxios.post).toHaveBeenCalledTimes(2);
      const logArg = logs.createLog.mock.calls[0][0];
      expect(logArg.eventType).toBe("Purchase");
      expect(logArg.pixelResults).toHaveLength(2);
    });

    it("Redep → Purchase succeeds without the unique-check", async () => {
      const result = await service.event(FbEventEnum.Redep, makeDto());

      expect(result.success).toBe(true);
      // Redep never consults the duplicate guard.
      expect(mockRepo.isSessionEventLogExists).not.toHaveBeenCalled();
      expect(mockedAxios.post).toHaveBeenCalledTimes(2);
    });

    it("Subscribe → Subscribe fans out to every pixel", async () => {
      const result = await service.event(FbEventEnum.Subscribe, makeDto());

      expect(result.success).toBe(true);
      expect(mockedAxios.post).toHaveBeenCalledTimes(2);
      const logArg = logs.createLog.mock.calls[0][0];
      expect(logArg.eventType).toBe("Subscribe");
    });

    it("still records the event when the PWA tracks no pixels (CAPI skipped)", async () => {
      mockRepo.getPwaPixels.mockResolvedValueOnce([]);

      const result = await service.event(FbEventEnum.Reg, makeDto());

      expect(result.success).toBe(true);
      expect(mockedAxios.post).not.toHaveBeenCalled();
      expect(logs.createLog).toHaveBeenCalledTimes(1);
      const logArg = logs.createLog.mock.calls[0][0];
      expect(logArg.pixelResults).toHaveLength(0);
    });

    it("records a mixed result when one pixel's CAPI call fails", async () => {
      mockedAxios.post
        .mockRejectedValueOnce(new Error("network down"))
        .mockResolvedValueOnce({ data: { fbtrace_id: "ok" }, status: 200 });

      const result = await service.event(FbEventEnum.Dep, makeDto());

      // At least one pixel succeeded, so the dispatch is a success overall.
      expect(result.success).toBe(true);
      const logArg = logs.createLog.mock.calls[0][0];
      expect(logArg.pixelResults).toHaveLength(2);
      const statuses = logArg.pixelResults.map((r: any) => r.status);
      expect(statuses).toContain("error");
      expect(statuses).toContain("success");
    });

    it("throws RpcException if a non-Redep event was already logged", async () => {
      mockRepo.isSessionEventLogExists.mockResolvedValueOnce(true);

      await expect(
        service.event(FbEventEnum.Reg, makeDto()),
      ).rejects.toBeInstanceOf(RpcException);
      expect(mockedAxios.post).not.toHaveBeenCalled();
    });

    it("processes a repeat Dep as a redep Purchase instead of rejecting", async () => {
      mockRepo.isSessionEventLogExists.mockResolvedValueOnce(true);

      const result = await service.event(FbEventEnum.Dep, makeDto());

      expect(result.success).toBe(true);
      expect(mockedAxios.post).toHaveBeenCalledTimes(2);
      const logArg = logs.createLog.mock.calls[0][0];
      expect(logArg.eventType).toBe("Purchase");
    });
  });
});
