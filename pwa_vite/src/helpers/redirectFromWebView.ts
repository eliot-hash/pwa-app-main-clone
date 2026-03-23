import { isAndroidDevice } from "./device";

export const redirectFromWebView = (): void => {
  if (!isAndroidDevice()) return;

  setTimeout(() => {
    const currentURL = window.location.href.replace(/^https?:\/\//, "");
    const chromeIntent = `intent://${currentURL}#Intent;scheme=https;package=com.android.chrome;end`;
    window.location.href = chromeIntent;
  }, 100);
};
