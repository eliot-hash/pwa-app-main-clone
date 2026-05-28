import {
  isAndroidDevice,
  // isIOSDevice
} from "./device";

export const redirectFromWebView = (): void => {
  // iOS: open in Safari via x-safari-https:// scheme
  //
  // if (isIOSDevice()) {
  //   const safariUrl = window.location.href.replace(/^https?:\/\//, "x-safari-https://");
  //   window.location.href = safariUrl;
  //   return;
  // }

  // Android: open in Chrome via Intent scheme
  if (!isAndroidDevice()) return;

  setTimeout(() => {
    const currentURL = window.location.href.replace(/^https?:\/\//, "");
    const chromeIntent = `intent://${currentURL}#Intent;scheme=https;package=com.android.chrome;end`;
    window.location.href = chromeIntent;
  }, 100);
};
