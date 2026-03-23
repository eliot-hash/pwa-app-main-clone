export const detectWebView = () => {
  if (typeof window === "undefined" || typeof navigator === "undefined") {
    return false;
  }

  const userAgent = navigator.userAgent || "";

  // Check for common social media in-app browsers
  const isSocialApp = /Instagram|FBAN|FBAV|Telegram|Line|WeChat|MicroMessenger|Snapchat|Twitter|TikTok|WhatsApp|Viber|Threads/i.test(userAgent);
  
  // Standard Android WebView indicator
  const isAndroidWebView = /;\s*wv\)/.test(userAgent);

  // iOS WebView indicator (AppleWebKit but no Safari)
  const isIosWebView = /iPhone|iPod|iPad/.test(userAgent) && !userAgent.includes("Safari");

  const isTelegramWebApp =
    typeof window.Telegram !== "undefined" && typeof window.Telegram.WebApp !== "undefined";

  const isTelegramWebViewAndroid =
    /Android/i.test(userAgent) && typeof window.TelegramWebview !== "undefined";

  const isTelegramWebViewIOS =
    /iPad|iPhone|iPod/.test(userAgent) &&
    typeof window.TelegramWebviewProxy !== "undefined" &&
    typeof window.TelegramWebviewProxyProto !== "undefined";

  return isSocialApp || isAndroidWebView || isIosWebView || isTelegramWebApp || isTelegramWebViewAndroid || isTelegramWebViewIOS;
};
