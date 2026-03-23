import { isAndroidDevice, isIOSDevice } from "./device";

export const detectWebView = () => {
  if (typeof window === "undefined" || typeof navigator === "undefined") {
    return false;
  }

  const userAgent = navigator.userAgent || "";

  // Check for common social media in-app browsers via User-Agent strings.
  // These apps often use their own internal WebView configurations.
  const isSocialApp =
    /Instagram|FBAN|FBAV|Telegram|Line|WeChat|MicroMessenger|Snapchat|Twitter|TikTok|WhatsApp|Viber|Threads/i.test(
      userAgent
    );

  // Standard Android WebView indicator. The "; wv)" string is a reliable
  // marker injected into the User-Agent by the Android system WebView.
  const isAndroidWebView = /;\s*wv\)/.test(userAgent);

  // iOS WebView indicator. If it's an iOS device and uses AppleWebKit,
  // but doesn't mention "Safari", it's almost certainly an in-app WebView.
  const isIosWebView = isIOSDevice() && !userAgent.includes("Safari");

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
