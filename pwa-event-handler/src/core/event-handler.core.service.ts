import { Injectable, Logger, OnModuleInit, Inject } from "@nestjs/common";
import { createHash, randomBytes } from "crypto";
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

// Result of sending one event to one pixel — one EventPixel row downstream.
type PixelResult = {
  pixelTokenId: string;
  status: LogStatus;
  responseData: any;
};

const eventMap = new Map<FbEventEnum, EventType>([
  [FbEventEnum.Dep, EventType.Purchase],
  [FbEventEnum.Redep, EventType.Purchase],
  [FbEventEnum.Subscribe, EventType.Subscribe],
  [FbEventEnum.Reg, EventType.CompleteRegistration],
]);

@Injectable()
export class EventHandlerCoreService implements OnModuleInit {
  private readonly log = new Logger(EventHandlerCoreService.name);
  private readonly graphVersion = process.env.FB_GRAPH_VERSION ?? "v25.0";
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
    const { fbclid, offerId, utmSource, clientIp, userAgent } = event._meta;

    const { session } = await this.repo.upsertSession({
      pwaDomain: event.pwaDomain,
      landingUrl: event.landingUrl ?? null,
      queryStringRaw: event.queryStringRaw ?? null,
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
      userAgent,
      sessionId,
    });
    this.log.debug({ tag: "viewContent:payload", payload });

    // Fan the event out to every pixel the PWA tracks (M2M). The event is always
    // recorded, even when the PWA has no pixels — CAPI is simply skipped then.
    const { success, fb } = await this.dispatchToPixels(
      session.pwaAppId,
      sessionId,
      eventName,
      payload,
    );
    this.log.log({ tag: "viewContent:fb-response", fb });
    return { success, fb, sessionId };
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
      userAgent: event._meta.userAgent,
      sessionId,
    });

    this.log.debug({ tag: "pwaFirstOpen:payload", payload });
    const { success, fb } = await this.dispatchToPixels(
      sess.pwaAppId,
      sessionId,
      eventName,
      payload,
    );
    this.log.log({ tag: "pwaFirstOpen:fb-response", fb });
    return { success, fb };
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
        // A repeat `dep` is still a real deposit — trackers often send `dep`
        // for every deposit instead of `redep`. Reclassify instead of 400-ing
        // so the Purchase still reaches CAPI.
        if (event === FbEventEnum.Dep) {
          this.eventsCounter.labels(event, "dep_as_redep").inc();
          event = FbEventEnum.Redep;
        } else {
          this.eventsCounter.labels(event, "duplicate").inc();
          throw new RpcException({
            code: status.INVALID_ARGUMENT,
            message: "You can not use this session for this type of event",
          });
        }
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

    const { success, fb } = await this.dispatchToPixels(
      sess.pwaAppId,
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
    return { success, fb };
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
      userAgent: event._meta.userAgent,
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
      userAgent: event._meta.userAgent,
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
      userAgent: event._meta.userAgent,
      sessionId,
    });
    this.log.debug({ tag: "subscribe:payload", payload });
    return payload;
  }

  // Single place that persists an event to the stats. Called both from the
  // normal CAPI path (finally block) and from the no-pixel early return, so an
  // event is recorded regardless of whether Facebook was contacted at all.
  // Publishes ONE EventLog (+ one EventPixel per pixel result) to the logger via
  // Kafka. The event is always recorded, even when the PWA tracks no pixels.
  private async writeEventLog(args: {
    sessionId: string;
    eventType: EventType;
    payload: unknown;
    pixelResults: PixelResult[];
  }) {
    const { sessionId, eventType, payload, pixelResults } = args;
    try {
      const eventId =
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
        eventType,
        eventId,
        revenue: null,
        clientIp: clientIp ?? null,
        userAgent: userAgent ?? null,
        countryCode,
        countryName,
        region: null,
        pixelResults: pixelResults.map((r) => ({
          pixelTokenId: r.pixelTokenId,
          status: r.status === LogStatus.success ? "success" : "error",
          responseData: r.responseData,
        })),
      });
    } catch (logError) {
      this.log.error({ tag: "db-logging-error", error: logError });
      this.eventsCounter.labels(eventType, "db_log_error").inc();
    }
  }

  // Fires the CAPI event to EVERY pixel the PWA tracks (M2M), records one
  // EventLog with an EventPixel per pixel, and never throws — a pixel failure is
  // captured as an error result. A PWA with zero pixels still gets its EventLog.
  private async dispatchToPixels(
    pwaAppId: string | null | undefined,
    sessionId: string,
    eventType: EventType,
    payload: any,
  ): Promise<{ success: boolean; fb: string }> {
    const pixels = pwaAppId ? await this.repo.getPwaPixels(pwaAppId) : [];
    const results: PixelResult[] = [];
    for (const pixel of pixels) {
      results.push(await this.sendToOnePixel(pixel, eventType, payload));
    }
    await this.writeEventLog({ sessionId, eventType, payload, pixelResults: results });

    const anyOk = results.some((r) => r.status === LogStatus.success);
    const fb = JSON.stringify(
      pixels.length === 0
        ? { skipped: "no pixels for this PWA — CAPI not sent" }
        : results.map((r) => ({ pixel: r.pixelTokenId, status: r.status })),
    );
    return { success: pixels.length === 0 ? true : anyOk, fb };
  }

  // Sends the CAPI event to ONE pixel and updates that token's health. Returns
  // the per-pixel result; never throws.
  private async sendToOnePixel(
    pixel: {
      id: string;
      pixelId: bigint | null;
      token: string;
      status: Status;
      consecutiveErrors: number;
    },
    eventType: EventType,
    payload: any,
  ): Promise<PixelResult> {
    const endTimer = this.durationHistogram.startTimer({ event: eventType });
    let logStatus: LogStatus = LogStatus.success;
    let tokenStatusTarget: Status | null = null;
    let tokenErrorMessage: string | null = null;
    let responseData: any = null;

    if (pixel.pixelId == null) {
      endTimer({ http_status: "skipped" });
      return {
        pixelTokenId: pixel.id,
        status: LogStatus.error,
        responseData: { error: "pixel token has no pixel_id" },
      };
    }

    let url = `${this.baseGraphUrl}/${this.graphVersion}/${encodeURIComponent(String(pixel.pixelId))}/events`;

    try {
      if (process.env.FB_MOCK === "true") {
        responseData = {
          events_received: (payload as any)?.data?.length ?? 1,
          fbtrace_id: `MOCK-${Math.random().toString(36).slice(2, 10)}`,
        };
        endTimer({ http_status: "200" });
        tokenStatusTarget = Status.active;
      } else {
        url = `${url}?access_token=${pixel.token}`;
        const { data, status: httpStatus } = await axios.post(url, payload, {
          headers: { "Content-Type": "application/json" },
          timeout: 7000,
        });
        this.log.log({
          tag: "fb-capi",
          pixel: pixel.pixelId?.toString(),
          status: httpStatus,
          fbtrace_id: data?.fbtrace_id,
        });
        responseData = data;
        this.eventsCounter.labels(eventType, "success").inc();
        endTimer({ http_status: String(httpStatus) });
        tokenStatusTarget = Status.active;
      }
    } catch (e) {
      logStatus = LogStatus.error;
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
        tokenStatusTarget = fbErrorToTokenStatus(data);
        if (tokenStatusTarget) tokenErrorMessage = fbErrorMessage(data);
        responseData = { error: `FB ${httpStatus}: ${JSON.stringify(data)}` };
      } else if (axios.isAxiosError(err)) {
        statusCode = "timeout_or_network";
        this.log.error({ tag: "fb-capi:axios-error", error: err.message });
        responseData = { error: `FB request failed: ${err.message}` };
      } else {
        this.log.error({ tag: "fb-capi:unknown-error", error: String(e) });
        responseData = { error: String(e) };
      }
      this.eventsCounter.labels(eventType, "error").inc();
      endTimer({ http_status: statusCode });
    }

    // Token health: success self-heals (conditional no-op when already healthy);
    // a token-level FB error flips the status and bumps the error counter.
    try {
      if (tokenStatusTarget === Status.active) {
        if (pixel.status !== Status.active || pixel.consecutiveErrors > 0) {
          await this.repo.markTokenHealthy(pixel.id);
        }
      } else if (tokenStatusTarget) {
        await this.repo.markTokenError(
          pixel.id,
          tokenStatusTarget,
          tokenErrorMessage ?? "Facebook rejected the event",
        );
      }
    } catch (statusError) {
      this.log.error({ tag: "token-status-update-error", error: statusError });
    }

    return { pixelTokenId: pixel.id, status: logStatus, responseData };
  }

  private sha256(value: string): string {
    return createHash("sha256").update(value, "utf8").digest("hex");
  }

  private randHex(len: number): string {
    return randomBytes(Math.ceil(len / 2))
      .toString("hex")
      .slice(0, len);
  }

  // Builds the Graph API CAPI event body. user_data carries the full set of FB
  // advanced-matching keys as SHA-256 hex — the ones we don't collect (email,
  // phone, name, gender, dob, zip, and usually city/state) hash the empty
  // string, matching the agreed reference format. Country comes from the client
  // IP; US traffic gets Limited Data Use (LDU) flags.
  private payloadFbBuilder(input: FBPayload) {
    const ts = Number.isFinite(input.eventTime)
      ? Number(input.eventTime)
      : Math.floor(Date.now() / 1000);
    const id = input.eventId ?? this.randHex(10);
    const fbc = input.fbclid ? `fb.1.${ts}.${input.fbclid}` : undefined;
    const fbp = input.fbp ?? `fb.1.${ts}.${Math.floor(Math.random() * 1e12)}`;

    const geoData = input.clientIp ? geo.lookup(input.clientIp) : null;
    const country = (geoData?.country || "").toUpperCase();
    const city = "";
    const state = "";

    const emptyHash = this.sha256("");
    const value =
      typeof (input as any).value === "number" ? (input as any).value : 0;
    const currency = (input as any).currency || "USD";

    const user_data: Record<string, unknown> = {
      em: emptyHash,
      ph: emptyHash,
      fn: emptyHash,
      ln: emptyHash,
      ge: emptyHash,
      db: emptyHash,
      ct: city ? this.sha256(city) : emptyHash,
      st: state ? this.sha256(state) : emptyHash,
      zp: emptyHash,
      country: this.sha256(country),
      // Stable per-session external_id (hashed), not a throwaway random.
      external_id: this.sha256(input.sessionId ?? this.randHex(20)),
      client_ip_address: input.clientIp,
      client_user_agent: input.userAgent || "",
      fbc,
      fbp,
      subscription_id: this.randHex(24),
    };

    const custom_data: Record<string, unknown> = {
      content_ids: input.offerId ? [input.offerId] : undefined,
      content_type: input.offerId ? "product" : undefined,
      content_category: input.utmSource || undefined,
      currency,
      value,
    };

    // v25.0 server-event schema: value/currency are custom_data-only — there is
    // no top-level value/currency field, and Graph API drops unknown top-level
    // keys, so the conversion value must live inside custom_data.
    const event: Record<string, unknown> = {
      event_name: (input as any).eventName,
      event_time: ts,
      event_id: id,
      event_source_url: input.sourceUrl,
      action_source: "website",
      user_data,
      custom_data,
      opt_out: false,
      data_processing_options: country === "US" ? ["LDU"] : [],
    };

    if (country === "US") {
      event.data_processing_options_country = 0;
      event.data_processing_options_state = 0;
    }

    return { data: [event] };
  }
}
