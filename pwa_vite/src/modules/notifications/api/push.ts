import { axiosInstance } from "../../../axios/instance";
import type { AnalyticsPayload, SubscriptionPayload } from "../types";

export const registerSubscription = async ({
  pwaAppId,
  endpoint,
  p256dh,
  authKey,
  lang,
  timezone,
}: SubscriptionPayload) => {
  try {
    const { data } = await axiosInstance.post(`/api/push/subscribe/${pwaAppId}`, {
      endpoint,
      p256dh,
      authKey,
      lang,
      timezone,
    });

    return data;
  } catch (error) {
    console.error(error);
    throw error;
  }
};

export const sendAnalytics = async ({ sendLogId, eventType }: AnalyticsPayload) => {
  try {
    const { data } = await axiosInstance.post(`/api/push/track`, {
      sendLogId,
      eventType,
    });

    return data;
  } catch (error) {
    console.error(error);
    throw error;
  }
};
