export interface TrackPushEventPayload {
  sendLogId: string | undefined;
  eventType: "opened" | "clicked" | "converted";
}

export const trackPushEvent = async ({
  sendLogId,
  eventType,
}: TrackPushEventPayload): Promise<void> => {
  if (!sendLogId) return;

  const BASE_URL = import.meta.env.VITE_APP_API_BASE_URL || "";
  const url = `${BASE_URL}/api/push/track`;

  try {
    await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ sendLogId, eventType }),
    });
  } catch (error) {
    console.error(`[SW] Failed to track ${eventType} event:`, error);
  }
};
