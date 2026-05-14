export interface AnalyticsPayload {
  sendLogId: string;
  eventType: "opened" | "clicked" | "converted";
}
