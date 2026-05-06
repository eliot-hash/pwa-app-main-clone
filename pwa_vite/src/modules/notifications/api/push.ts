import { axiosInstance } from "../../../axios/instance";

export const getVapidPublicKey = async (appId: string): Promise<string> => {
  try {
    const { data } = await axiosInstance.get(`/api/push-compaigns/config/${appId}`);

    return data.publicKey;
  } catch (error) {
    console.error(error);
    throw error;
  }
};

export const registerSubscription = async (
  appId: string,
  subscription: PushSubscription,
  language: string,
  timezone: string
) => {
  try {
    const { data } = await axiosInstance.post(`/api/push-compaigns/subscribe/${appId}`, {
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
