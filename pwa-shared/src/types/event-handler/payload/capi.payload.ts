import {
  CampaignParams,
  MonetaryParams,
  DeviceContext,
  Timing,
  FbEventEnum,
} from "../common.types";

export type BasePayload = {
  sourceUrl: string;
  sessionId: string;
} & CampaignParams &
  DeviceContext &
  Timing;

export type ViewContentPayload = BasePayload & { eventName: "ViewContent" };
export type PageViewPayload = BasePayload & { eventName: "PageView" };
export type LeadPayload = BasePayload & { eventName: "Lead" };
export type CompleteRegistrationPayload = BasePayload & {
  eventName: "CompleteRegistration";
};
export type PurchasePayload = (BasePayload & MonetaryParams) & {
  eventName: "Purchase";
};
export type SubscribePayload = (BasePayload & MonetaryParams) & {
  eventName: "Subscribe";
};

export type FBPayload =
  | ViewContentPayload
  | PageViewPayload
  | LeadPayload
  | CompleteRegistrationPayload
  | PurchasePayload
  | SubscribePayload;

export type EventMeta = {
  pixelId: number | bigint | string;
  clientIp: string;
  userAgent: string;
  sessionId?: string;
  pwaDomain: string;
  value?: number;
  currency?: string;
  sub1?: string;
} & Pick<CampaignParams, "fbclid" | "offerId" | "utmSource">;

export type AnyEventDto = {
  eventType: FbEventEnum;
  pwaDomain: string;
  landingUrl?: string;
  queryStringRaw?: string;
  sessionId?: string;
  pixelId?: number;
  value?: string;
  currency?: string;
} & { _meta: EventMeta };
