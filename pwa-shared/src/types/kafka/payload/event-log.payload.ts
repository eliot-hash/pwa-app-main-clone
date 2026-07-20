type EventType =
  | "ViewContent"
  | "PageView"
  | "Lead"
  | "CompleteRegistration"
  | "Purchase"
  | "Subscribe";
type LogStatus = "success" | "error";

export interface CreateEventLogPayload {
  sessionId: string;
  // Null when the traffic carried no pixel_id: the event is still recorded and
  // linked to the PWA, only the Facebook CAPI send is skipped.
  pixelId: string | null;
  eventType: EventType;
  eventId: string;
  status: LogStatus;
  responseData?: any;
  region?: string | null;
  countryCode?: string | null;
  countryName?: string | null;
  clientIp?: string | null;
  userAgent?: string | null;
  revenue?: number | null;
}
