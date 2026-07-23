type EventType =
  | "ViewContent"
  | "PageView"
  | "Lead"
  | "CompleteRegistration"
  | "Purchase"
  | "Subscribe";
type LogStatus = "success" | "error";

// One CAPI send result per pixel the PWA tracks. Becomes an EventPixel row.
export interface PixelResultPayload {
  pixelTokenId: string;
  status: LogStatus;
  responseData?: any;
}

export interface CreateEventLogPayload {
  sessionId: string;
  eventType: EventType;
  eventId: string;
  // One entry per pixel the PWA fanned this event out to. Empty when the PWA
  // tracks no pixels — the event is still recorded, only CAPI is skipped.
  pixelResults: PixelResultPayload[];
  region?: string | null;
  countryCode?: string | null;
  countryName?: string | null;
  clientIp?: string | null;
  userAgent?: string | null;
  revenue?: number | null;
}
