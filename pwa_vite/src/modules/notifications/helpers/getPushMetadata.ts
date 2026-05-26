import { getPWAData } from "../../../helpers/getPWAData";

export interface PushMetadata {
  title: string;
  body: string;
  iconUrl: string;
  deeplink: string;
  sendLogId: string | undefined;
}

export const getPushMetadata = (data: PushMessageData | null): PushMetadata => {
  const iconUrl = getPWAData("iconUrl");

  const defaults: PushMetadata = {
    title: "Notification Title",
    body: "Notification Body",
    iconUrl: iconUrl || "/placeholder.webp",
    deeplink: "/",
    sendLogId: "Notification Send Log ID",
  };

  if (!data) return defaults;

  try {
    const payload = data.json();

    console.log(payload);

    return {
      title: payload.title || defaults.title,
      body: payload.body || defaults.body,
      iconUrl: payload.iconUrl || defaults.iconUrl,
      deeplink: payload.deeplink || defaults.deeplink,
      sendLogId: payload.sendLogId,
    };
  } catch {
    return {
      ...defaults,
      body: data.text(),
    };
  }
};
