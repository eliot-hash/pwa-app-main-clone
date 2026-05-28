import { isAndroidDevice, isIOSDevice } from "./device";

export const detectWebView = () => {
  if (typeof window === "undefined" || typeof navigator === "undefined") {
    return false;
  }

  const userAgent = navigator.userAgent || "";

  // Check for common social media in-app browsers via User-Agent strings.
  // Extended list: added LinkedIn, Pinterest, VK, Gmail (GSA), Yandex.
  const isSocialApp =
    /Instagram|FBAN|FBAV|Telegram|Line|WeChat|MicroMessenger|Snapchat|Twitter|TikTok|WhatsApp|Viber|Threads|LinkedInApp|Pinterest|VKApp|GSA|YaBrowser/i.test(
      userAgent
    );

  // Standard Android WebView indicator. The "; wv)" string is a reliable
  // marker injected into the User-Agent by the Android system WebView.
  const isAndroidWebView = /;\s*wv\)/.test(userAgent);

  // iOS WebView indicator: iOS device + AppleWebKit, but NOT a known standalone browser.
  // Excludes Safari, Chrome iOS (CriOS), Firefox iOS (FxiOS), Edge iOS (EdgiOS),
  // Opera iOS (OPiOS), Google Search App (GSA), and DuckDuckGo.
  const isIosWebView =
    isIOSDevice() &&
    /AppleWebKit/.test(userAgent) &&
    !/(Safari|CriOS|FxiOS|EdgiOS|OPiOS|GSA|DuckDuckGo)/.test(userAgent);

  // Specific check for Telegram WebApps (Mini Apps).
  // These inject a specific Telegram object into the global window.
  const isTelegramWebApp =
    typeof window.Telegram !== "undefined" && typeof window.Telegram.WebApp !== "undefined";

  // Check for Telegram's internal WebView on Android.
  // Telegram sometimes injects 'TelegramWebview' into the window object.
  const isTelegramWebViewAndroid =
    isAndroidDevice() && typeof window.TelegramWebview !== "undefined";

  // Check for Telegram's internal WebView on iOS.
  // iOS Telegram WebViews use specific proxy objects for communication.
  const isTelegramWebViewIOS =
    isIOSDevice() &&
    typeof window.TelegramWebviewProxy !== "undefined" &&
    typeof window.TelegramWebviewProxyProto !== "undefined";

  return (
    isSocialApp ||
    isAndroidWebView ||
    isIosWebView ||
    isTelegramWebApp ||
    isTelegramWebViewAndroid ||
    isTelegramWebViewIOS
  );
};
