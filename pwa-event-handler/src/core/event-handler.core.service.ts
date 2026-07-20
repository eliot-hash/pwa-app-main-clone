import { Injectable, Logger, OnModuleInit, Inject } from "@nestjs/common";
import axios, { AxiosError } from "axios";
import { EventType, LogStatus, Status } from "@prisma/client";
import { EventHandlerRepository } from "./event-handler.repository";
import { fbErrorToTokenStatus, fbErrorMessage } from "../common/fb-token-status";
import { EventLogKafkaProducer } from "../kafka/event-log.kafka.producer";
import { FbEventEnum } from "../../../pwa-shared/src/types/event-handler/common.types";
import { FBPayload } from "../../../pwa-shared/src/types/event-handler/payload/capi.payload";
import { ViewContentDto } from "../../../pwa-shared/src/types/event-handler/dto/view-content.dto";
import { PwaFirstOpenDto } from "../../../pwa-shared/src/types/event-handler/dto/first-open.dto";
import { CompleteRegistrationDto } from "../../../pwa-shared/src/types/event-handler/dto/complete-registration.dto";
import { PurchaseDto } from "../../../pwa-shared/src/types/event-handler/dto/purchase.dto";
import { SubscribeDto } from "../../../pwa-shared/src/types/event-handler/dto/subscribe.dto";
import * as geo from "geoip-country";
import { ClientGrpc, RpcException } from "@nestjs/microservices";
import { status } from "@grpc/grpc-js";
import { FbEventDto } from "../../../pwa-shared/src/types/event-handler/dto/event.dto";
import { PwaSession } from "@prisma/client";
import { InjectMetric } from "@willsoto/nestjs-prometheus";
import { Counter, Histogram } from "prom-client";
import { Observable } from "rxjs";

interface PushServiceClient {
  UpdateSubscriberState(data: {
    pwaAppId: string;
    hasInstall?: boolean;
    hasRegistration?: boolean;
    hasDeposit?: boolean;
  }): Observable<any>;
}

const eventMap = new Map<FbEventEnum, EventType>([
  [FbEventEnum.Dep, EventType.Purchase],
  [FbEventEnum.Redep, EventType.Purchase],
  [FbEventEnum.Subscribe, EventType.Subscribe],
  [FbEventEnum.Reg, EventType.CompleteRegistration],
]);

class FacebookApiError extends Error {
  fb: string;

  constructor(message: string, fbDetails: any) {
    const fbJson =
      typeof fbDetails === "string" ? fbDetails : JSON.stringify(fbDetails);
    super(message);
    this.name = "FacebookApiError";
    this.fb = fbJson;
    Object.setPrototypeOf(this, FacebookApiError.prototype);
  }
}

@Injectable()
export class EventHandlerCoreService implements OnModuleInit {
  private readonly log = new Logger(EventHandlerCoreService.name);
  private readonly graphVersion = process.env.FB_GRAPH_VERSION ?? "v21.0";
  private readonly baseGraphUrl =
    process.env.BASE_GRAPH_URL || "https://graph.facebook.com";

  private pushSvc!: PushServiceClient;

  constructor(
    private readonly repo: EventHandlerRepository,
    private readonly logs: EventLogKafkaProducer,
    @Inject("PUSH_SERVICE") private readonly pushClient: ClientGrpc,
    @InjectMetric("fb_capi_events_total") public eventsCounter: Counter<string>,
    @InjectMetric("fb_capi_duration_seconds")
    public durationHistogram: Histogram<string>,
  ) {}

  onModuleInit() {
    this.eventsCounter.labels("Init", "boot").inc(0);
    this.pushSvc = this.pushClient.getService<PushServiceClient>("PushService");
  }

  private updatePushState(
    pwaAppId: string | null | undefined,
    state: {
      hasInstall?: boolean;
      hasRegistration?: boolean;
      hasDeposit?: boolean;
    },
  ) {
    if (!pwaAppId) return;
    this.pushSvc.UpdateSubscriberState({ pwaAppId, ...state }).subscribe({
      error: (e) =>
        this.log.error({
          tag: "push:updateState:error",
          pwaAppId,
          state,
          error: e?.message,
        }),
    });
  }

  async viewContent(event: ViewContentDto) {
    this.log.debug({ tag: "viewContent:input", event });
    const { pixelId, fbclid, offerId, utmSource, clientIp } = event._meta;

    // No pixel_id in the traffic is NOT fatal: the session and its events are
    // still recorded and linked to the PWA (that's the product analytics) —
    // only the Facebook CAPI send is skipped, since it needs a pixel.
    if (!pixelId) {
      this.eventsCounter.labels("ViewContent", "missing_pixel_id").inc();
      this.log.warn({
        tag: "viewContent:no-pixel",
        pwaDomain: event.pwaDomain,
        message: "No pixel_id in traffic — tracking continues, CAPI skipped",
      });
    }

    const { session } = await this.repo.upsertSession({
      pwaDomain: event.pwaDomain,
      landingUrl: event.landingUrl ?? null,
      queryStringRaw: event.queryStringRaw ?? null,
      pixelId,
      fbclid: fbclid ?? null,
      offerId: offerId ?? null,
      utmSource: utmSource ?? null,
      sub1: undefined,
    });
    const sessionId = session.id;
    const eventName = "ViewContent";
    const payload = this.payloadFbBuilder({
      eventName,
      sourceUrl: event.landingUrl || `https://${event.pwaDomain}`,
      fbclid,
      offerId,
      utmSource,
      clientIp,
      sessionId,
    });
    this.log.debug({ tag: "viewContent:payload", payload });

    try {
      const fb = await this.sendToFacebookApi(
        pixelId,
        sessionId,
        eventName,
        payload,
      );
      this.log.log({ tag: "viewContent:fb-response", fb });
      return { success: true, fb, sessionId };
    } catch (e: any) {
      if (e instanceof FacebookApiError) {
        this.log.error({
          tag: "viewContent:fb-error",
          error: e.message,
          fb: e.fb,
        });
        return { success: false, fb: e.fb, sessionId };
      }
      throw e;
    }
  }

  async pwaFirstOpen(event: PwaFirstOpenDto) {
    this.log.debug({ tag: "pwaFirstOpen:input", event });

    const sessionId = event.sessionId;
    const sess = await this.repo.getSessionById(sessionId);
    this.log.debug({ tag: "pwaFirstOpen:session", sess });

    if (!sess) {
      this.eventsCounter.labels("Lead", "session_not_found").inc();
      return {
        success: true,
        fb: JSON.stringify({ message: "Session not found for first open." }),
      };
    }

    const pixelId = sess.pixelId;
    const sourceUrl = `https://${event.pwaDomain}`;

    const eventName = "Lead";
    const exists = await this.repo.isSessionEventLogExists(
      sessionId,
      eventName,
    );
    if (exists) {
      this.eventsCounter.labels("Lead", "duplicate").inc();
      throw new RpcException({
        code: status.INVALID_ARGUMENT,
        message: "You can not use this session for this type of event",
      });
    }

    const payload = this.payloadFbBuilder({
      eventName,
      sourceUrl,
      clientIp: event._meta.clientIp,
      sessionId,
    });

    this.log.debug({ tag: "pwaFirstOpen:payload", payload });
    let fbResponse: string;
    let success = true;
    try {
      fbResponse = await this.sendToFacebookApi(
        pixelId,
        sessionId,
        eventName,
        payload,
      );
      this.log.log({ tag: "pwaFirstOpen:fb-response", fb: fbResponse });
    } catch (e: any) {
      success = false;
      if (e instanceof FacebookApiError) {
        this.log.error({
          tag: "pwaFirstOpen:fb-error",
          error: e.message,
          fb: e.fb,
        });
        fbResponse = e.fb;
      } else {
        this.log.error({ tag: "pwaFirstOpen:unknown-error", error: e.message });
        fbResponse = JSON.stringify({ error: e.message });
      }
    }
    return { success, fb: fbResponse };
  }

  async event(event: FbEventEnum, dto: FbEventDto) {
    const domainData = await this.repo.getPwaEventProfileByDomain(
      dto.pwaDomain,
    );
    const eventsProfile = domainData?.pwaApp?.eventsProfile;

    if (eventsProfile) {
      let isAllowed = true;
      switch (event) {
        case FbEventEnum.Reg:
          isAllowed = eventsProfile.reg;
          break;
        case FbEventEnum.Subscribe:
          isAllowed = eventsProfile.sub;
          break;
        case FbEventEnum.Dep:
          isAllowed = eventsProfile.dep;
          break;
        case FbEventEnum.Redep:
          isAllowed = eventsProfile.redep;
          break;
      }
      if (!isAllowed) {
        this.log.debug({
          tag: `event:blocked-by-profile`,
          event,
          domain: dto.pwaDomain,
        });
        return {
          success: true,
          fb: JSON.stringify({
            message: `Event ${event} is disabled for this PWA.`,
          }),
        };
      }
    }

    if (event !== FbEventEnum.Redep) {
      const exists = await this.repo.isSessionEventLogExists(
        dto.sessionId,
        eventMap.get(event)!,
      );
      if (exists) {
        this.eventsCounter.labels(event, "duplicate").inc();
        throw new RpcException({
          code: status.INVALID_ARGUMENT,
          message: "You can not use this session for this type of event",
        });
      }
    }

    const sessionId = dto.sessionId;
    const sess = await this.repo.getSessionById(sessionId);
    if (!sess) {
      this.eventsCounter.labels(event, "session_not_found").inc();
      return {
        success: false,
        fb: JSON.stringify({ message: "Session not found for." }),
      };
    }

    const pixelId = sess.pixelId;
    const sourceUrl = `https://${dto.pwaDomain}`;
    let payload: any;
    let eventName: EventType;

    switch (event) {
      case FbEventEnum.Reg:
        eventName = "CompleteRegistration";
        this.eventsCounter.labels(eventName, "processing_start").inc();
        payload = await this.completeRegistration(
          dto,
          sess,
          eventName,
          sourceUrl,
        );
        break;

      case FbEventEnum.Redep:
        eventName = "Purchase";
        this.eventsCounter.labels(eventName, "processing_redep").inc();
        payload = await this.purchase(
          dto as PurchaseDto,
          sess,
          eventName,
          sourceUrl,
        );
        break;

      case FbEventEnum.Dep:
        eventName = "Purchase";
        this.eventsCounter.labels(eventName, "processing_dep").inc();
        payload = await this.purchase(
          dto as PurchaseDto,
          sess,
          eventName,
          sourceUrl,
        );
        break;

      case FbEventEnum.Subscribe:
        eventName = "Subscribe";
        this.eventsCounter.labels(eventName, "processing_start").inc();
        payload = await this.subscribe(
          dto as SubscribeDto,
          sess,
          eventName,
          sourceUrl,
        );
        break;

      default:
        this.eventsCounter.labels("Unknown", "invalid_enum_arg").inc();
        throw new RpcException({
          code: status.INVALID_ARGUMENT,
          message: "Invalid event name.",
        });
    }

    try {
      const fb = await this.sendToFacebookApi(
        pixelId,
        sessionId,
        eventName,
        payload,
      );
      this.log.log({ tag: `${event}:fb-response`, fb });
      if (event === FbEventEnum.Reg) {
        this.updatePushState(sess.pwaAppId, { hasRegistration: true });
      } else if (event === FbEventEnum.Dep || event === FbEventEnum.Redep) {
        this.updatePushState(sess.pwaAppId, { hasDeposit: true });
      }
      return { success: true, fb };
    } catch (e: any) {
      if (e instanceof FacebookApiError) {
        this.log.error({
          tag: `${event}:fb-error`,
          error: e.message,
          fb: e.fb,
        });
        return { success: false, fb: e.fb };
      }
      throw e;
    }
  }

  async completeRegistration(
    event: CompleteRegistrationDto,
    sess: PwaSession,
    eventName: EventType,
    sourceUrl: string,
  ) {
    this.log.debug({ tag: "completeRegistration:input", event });
    const sessionId = sess.id;
    const payload = this.payloadFbBuilder({
      eventName,
      sourceUrl,
      clientIp: event._meta.clientIp,
      sessionId,
    });
    this.log.debug({ tag: "completeRegistration:payload", payload });
    return payload;
  }

  async purchase(
    event: PurchaseDto,
    sess: PwaSession,
    eventName: EventType,
    sourceUrl: string,
  ) {
    this.log.debug({ tag: "purchase:input", event });

    const sessionId = sess.id;
    const payload = this.payloadFbBuilder({
      eventName: eventName,
      sourceUrl,
      value: event.value,
      currency: event.currency,
      clientIp: event._meta.clientIp,
      sessionId,
    });
    this.log.debug({ tag: "purchase:payload", payload });
    return payload;
  }

  async subscribe(
    event: SubscribeDto,
    sess: PwaSession,
    eventName: EventType,
    sourceUrl: string,
  ) {
    this.log.debug({ tag: "subscribe:input", event });

    const sessionId = sess.id;
    const payload = this.payloadFbBuilder({
      eventName,
      sourceUrl,
      value: event.value,
      currency: event.currency,
      clientIp: event._meta.clientIp,
      sessionId,
    });
    this.log.debug({ tag: "subscribe:payload", payload });
    return payload;
  }

  // Single place that persists an event to the stats. Called both from the
  // normal CAPI path (finally block) and from the no-pixel early return, so an
  // event is recorded regardless of whether Facebook was contacted at all.
  private async writeEventLog(args: {
    sessionId: string;
    pixelId: string | null;
    eventType: EventType;
    payload: unknown;
    logStatus: LogStatus;
    responseData: any;
    eventId?: string;
  }) {
    const { sessionId, pixelId, eventType, payload, logStatus, responseData } =
      args;
    try {
      const eventId =
        args.eventId ??
        (payload as any)?.data?.[0]?.event_id ??
        (payload as any)?.data?.[0]?.eventId ??
        Math.random().toString(36).slice(2, 12);

      const clientIp = (payload as any)?.data?.[0]?.user_data
        ?.client_ip_address as string | undefined;
      const userAgent = (payload as any)?.data?.[0]?.user_data
        ?.client_user_agent as string | undefined;

      const geoData = clientIp ? geo.lookup(clientIp) : null;
      const countryCode = geoData?.country ?? null;

      let countryName: string | null = null;
      if (countryCode) {
        try {
          const regionNames = new Intl.DisplayNames(["en"], { type: "region" });
          countryName = regionNames.of(countryCode) ?? null;
        } catch (e) {
          console.warn("Could not resolve country name via Intl", e);
          countryName = null;
        }
      }

      await this.logs.createLog({
        sessionId,
        pixelId: pixelId as any,
        eventType,
        eventId,
        status: logStatus,
        responseData,
        revenue: null,
        clientIp: clientIp ?? null,
        userAgent: userAgent ?? null,
        countryCode,
        countryName,
        region: null,
      });
    } catch (logError) {
      this.log.error({ tag: "db-logging-error", error: logError });
      this.eventsCounter.labels(eventType, "db_log_error").inc();
    }
  }

  private async sendToFacebookApi(
    pixelId: bigint | number | string | null | undefined,
    sessionId: string,
    eventType: EventType,
    payload: unknown,
  ) {
    const endTimer = this.durationHistogram.startTimer({ event: eventType });
    const pixelToken = pixelId
      ? await this.repo.findPixelTokenId(pixelId)
      : null;

    // No pixel / no registered token → nothing to send to Facebook, but the
    // event must still land in the stats. Record it and return instead of
    // throwing, so the analytics chain is never broken by a missing pixel.
    if (!pixelToken) {
      this.eventsCounter.labels(eventType, "missing_token").inc();
      endTimer({ http_status: "skipped" });
      const skipped = { skipped: "no pixel token — CAPI not sent" };
      await this.writeEventLog({
        sessionId,
        pixelId: null,
        eventType,
        payload,
        logStatus: LogStatus.error,
        responseData: skipped,
      });
      return JSON.stringify(skipped);
    }
    const fbToken = pixelToken.token;
    const eventId =
      (payload as any)?.data?.[0]?.event_id ??
      (payload as any)?.data?.[0]?.eventId ??
      Math.random().toString(36).slice(2, 12);

    const clientIp = (payload as any)?.data?.[0]?.user_data
      ?.client_ip_address as string | undefined;
    const userAgent = (payload as any)?.data?.[0]?.user_data
      ?.client_user_agent as string | undefined;

    let logStatus: LogStatus = LogStatus.success;
    let tokenStatusTarget: Status | null = null;
    let tokenErrorMessage: string | null = null;
    let responseData: any = null;
    let finalResult: string | FacebookApiError;
    let url = `${this.baseGraphUrl}/${this.graphVersion}/${encodeURIComponent(pixelId as number)}/events`;

    try {
      if (process.env.FB_MOCK === "true") {
        const mock = {
          events_received: (payload as any)?.data?.length ?? 1,
          fbtrace_id: `MOCK-${Math.random().toString(36).slice(2, 10)}`,
          echo: {
            pixel_id: pixelId,
            first_event_id: eventId,
            version: this.graphVersion,
          },
        };
        this.log.debug({ tag: "fb-capi:mock", mock });
        responseData = mock;
        finalResult = JSON.stringify(mock);
        endTimer({ http_status: "200" });
      } else {
        url = `${url}?access_token=${fbToken}`;
        const { data, status: httpStatus } = await axios.post(url, payload, {
          headers: { "Content-Type": "application/json" },
          timeout: 7000,
        });
        this.log.log({
          tag: "fb-capi",
          status: httpStatus,
          fbtrace_id: data?.fbtrace_id,
        });
        responseData = data;
        finalResult = JSON.stringify(data);

        this.eventsCounter.labels(eventType, "success").inc();
        endTimer({ http_status: String(httpStatus) });

        // FB accepted the token again — self-heal a previously error/expired token.
        tokenStatusTarget = Status.active;
      }
    } catch (e) {
      logStatus = LogStatus.error;
      let errorMessage: string;
      const err = e as AxiosError;
      let statusCode = "unknown";

      if (err.response) {
        const { status: httpStatus, data } = err.response;
        statusCode = String(httpStatus);
        this.log.warn({
          tag: "fb-capi:response-error",
          status: httpStatus,
          body: data,
        });
        // Only OAuth/token-level FB errors flip the token to error/expired;
        // transient network/payload errors leave the status untouched.
        tokenStatusTarget = fbErrorToTokenStatus(data);
        if (tokenStatusTarget) tokenErrorMessage = fbErrorMessage(data);
        responseData = { error: `FB ${httpStatus}: ${JSON.stringify(data)}` };
        errorMessage = `Facebook API Error ${httpStatus}`;
      } else if (axios.isAxiosError(err)) {
        statusCode = "timeout_or_network";
        this.log.error({
          tag: "fb-capi:axios-error",
          stage: "axios",
          error: err.message,
        });
        responseData = { error: `FB request failed: ${err.message}` };
        errorMessage = `Request Failed: ${err.message}`;
      } else {
        this.log.error({
          tag: "fb-capi:unknown-error",
          stage: "unknown",
          error: String(e),
        });
        responseData = { error: String(e) };
        errorMessage = `Unknown Error: ${String(e)}`;
      }

      this.eventsCounter.labels(eventType, "error").inc();
      endTimer({ http_status: statusCode });

      finalResult = new FacebookApiError(errorMessage, responseData);
    } finally {
      await this.writeEventLog({
        sessionId,
        pixelId: (pixelId as string) ?? null,
        eventType,
        payload,
        logStatus,
        responseData,
        eventId,
      });

      // Token health bookkeeping. Success self-heals (conditional — a no-op for
      // already-healthy tokens, so the hot path stays write-free); a token-level
      // FB error flips the status and bumps the consecutive-error counter.
      try {
        if (tokenStatusTarget === Status.active) {
          if (
            pixelToken.status !== Status.active ||
            pixelToken.consecutiveErrors > 0
          ) {
            await this.repo.markTokenHealthy(pixelToken.id);
          }
        } else if (tokenStatusTarget) {
          await this.repo.markTokenError(
            pixelToken.id,
            tokenStatusTarget,
            tokenErrorMessage ?? "Facebook rejected the event",
          );
        }
      } catch (statusError) {
        this.log.error({
          tag: "token-status-update-error",
          error: statusError,
        });
      }
    }
    if (finalResult instanceof FacebookApiError) {
      throw finalResult;
    }
    return finalResult;
  }

  private payloadFbBuilder(input: FBPayload) {
    const ts = Number.isFinite(input.eventTime)
      ? Number(input.eventTime)
      : Math.floor(Date.now() / 1000);
    const id = input.eventId ?? Math.random().toString(36).slice(2, 12);
    const fbc = input.fbclid ? `fb.1.${ts}.${input.fbclid}` : undefined;
    const fbp = input.fbp ?? `fb.1.${ts}.${Math.floor(Math.random() * 1e12)}`;

    const customBase = {
      content_ids: input.offerId ? [input.offerId] : undefined,
      content_type: input.offerId ? "product" : undefined,
      content_category: input.utmSource || undefined,
    };

    const monetary =
      "value" in input || "currency" in input
        ? {
            value: (input as any).value,
            currency: (input as any).currency,
          }
        : undefined;

    const event = {
      event_name: (input as any).eventName,
      event_time: ts,
      event_id: id,
      action_source: "website",
      event_source_url: input.sourceUrl,
      user_data: {
        external_id: input.sessionId,
        client_ip_address: input.clientIp,
        client_user_agent: input.userAgent,
        fbc,
        fbp,
      },
      custom_data: { ...customBase, ...(monetary ?? {}) },
    };

    return { data: [event] };
  }
}
