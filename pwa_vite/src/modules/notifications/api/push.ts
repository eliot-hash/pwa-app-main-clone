import { axiosInstance } from "../../../axios/instance";

export const registerSubscription = async ({
  pwaAppId,
  endpoint,
  p256dh,
  authKey,
  lang,
  timezone,
}: {
  pwaAppId: string;
  endpoint: string;
  p256dh: string;
  authKey: string;
  lang: string;
  timezone: string;
}) => {
  try {
    const { data } = await axiosInstance.post(`/api/push-campaigns/subscribe/${pwaAppId}`, {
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

export const sendAnalytics = async (
  messageId: string,
  type: "DELIVERED" | "CLICKED" | "DISMISSED"
) => {
  try {
    const { data } = await axiosInstance.post(`/api/push-campaigns/`, {
      messageId,
      type,
    });

    return data;
  } catch (error) {
    console.error(error);
    throw error;
  }
};
