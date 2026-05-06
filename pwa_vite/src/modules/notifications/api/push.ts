import { axiosInstance } from "../../../axios/instance";

export const registerSubscription = async (
  pwaAppId: string,
  subscription: PushSubscription,
  language: string,
  timezone: string
) => {
  try {
    const { data } = await axiosInstance.post(`/api/push-compaigns/subscribe/${pwaAppId}`, {
      subscription,
      language,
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
    const { data } = await axiosInstance.post("/api/v1/analytics", {
      messageId,
      type,
    });

    return data;
  } catch (error) {
    console.error(error);
    throw error;
  }
};
